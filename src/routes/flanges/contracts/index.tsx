import { useState, useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Globe2, Euro, DollarSign, Filter, Calendar, ChevronDown, FilterX, Check, ChevronsUpDown, Factory, Building2, MapPin, Trash2, Copy, RotateCcw, X, Layers, ArrowDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { REGIONS, COUNTRY_NAMES, incotermIncludesFreight, isManufacturerInRegion } from "@/lib/constants";
import { getEffectiveStatus, type Contract, type MonthlyQuota } from "@/lib/types";
import { getMasterScheduleProjects } from "@/functions/projects";
import { type Project } from "@/lib/types";
import { useI18n } from "@/lib/i18n";


import { getFlangesContracts, createFlangesContract, updateContractBaseInfo } from "@/functions/flanges-contracts";
import { getTowerManufacturers } from "@/functions/projects";
import { getFlangesSuppliers } from "@/functions/flanges-suppliers";

export const Route = createFileRoute("/flanges/contracts/")({
  loader: async () => {
    const { projects, contracts } = await import("@/functions/flanges-contracts").then(m => m.getFlangesDemandProjects());
    const [manufacturersList, suppliersList] = await Promise.all([
      getTowerManufacturers(),
      getFlangesSuppliers()
    ]);
    return { projects, contracts, manufacturersList, suppliersList };
  },
  component: ContractsList,
});

// ============================================================
// 3-segment bar: Consumed | Pending (CAO/PRE) | Remaining
// ============================================================
function ContractBar({ contract, projects }: { contract: Contract, projects: Project[] }) {
  const { t } = useI18n();
  const isDoorFrames = contract.componentType === "door_frames";
  const hasTargetSets = (contract.targetVolumeSets || 0) > 0;
  const isSetsUnit = isDoorFrames || hasTargetSets;
  const unit = isSetsUnit ? " sets" : "t";
  const total = isSetsUnit ? (contract.targetVolumeSets || 0) : contract.targetVolumeKg;
  const consumed = isSetsUnit ? (contract.consumedVolumeSets || 0) : contract.consumedVolumeKg;
  const pending = projects
    .filter(p => p.contractAssignments.some(a => a.contractId === contract.id))
    .filter(p => ["cao", "pre_release", "pre_approved"].includes(p.status))
    .reduce((sum, p) => {
      const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
      return sum + (isSetsUnit ? (assignment?.setsAssigned || 0) : (assignment?.tonnageAssigned || 0));
    }, 0);
  const remaining = Math.max(total - consumed - pending, 0);

  const pctConsumed = total > 0 ? (consumed / total) * 100 : 0;
  const pctPending = total > 0 ? (pending / total) * 100 : 0;
  const pctRemaining = total > 0 ? (remaining / total) * 100 : 0;

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v));

  return (
    <div className="w-full min-w-[200px] max-w-[240px]">
      {/* Bar - taller and more visible */}
      <div className="h-2.5 w-full bg-muted/40 overflow-hidden rounded-full flex shadow-inner">
        <div className="h-full bg-success" style={{ width: `${pctConsumed}%` }} title={`${t("flanges.contracts.tooltip.consumed")}: ${fmt(consumed)}${unit}`} />
        <div className="h-full bg-warning" style={{ width: `${pctPending}%` }} title={`${t("flanges.contracts.tooltip.pending")}: ${fmt(pending)}${unit}`} />
        <div className="h-full bg-muted-foreground/20" style={{ width: `${pctRemaining}%` }} title={`${t("flanges.contracts.tooltip.remaining")}: ${fmt(remaining)}${unit}`} />
      </div>
      {/* Color-coded value chips */}
      <div className="flex items-center gap-2 mt-2.5 flex-wrap">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-success/10 text-success text-[11px] font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-success inline-block" />
          {fmt(consumed)}<span className="font-normal opacity-70 ml-0.5">{unit}</span>
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-warning/10 text-warning text-[11px] font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-warning inline-block" />
          {fmt(pending)}<span className="font-normal opacity-70 ml-0.5">{unit}</span>
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted/50 text-muted-foreground text-[11px] font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 inline-block" />
          {fmt(remaining)}<span className="font-normal opacity-70 ml-0.5">{unit}</span>
        </span>
      </div>
    </div>
  );
}

// ============================================================
// PREDEFINED CONDITIONS
// ============================================================
const FLANGE_CONDITIONS = [
  "Base Price",
  "Quality Grade",
  "Weight",
  "Raw Material Surcharge",
  "Alloy Surcharge",
  "Machining Surcharge",
  "Drilling",
  "Coating / Painting",
  "Custom..."
];

const FLANGE_DIAMETER_OPTIONS = [
  {
    key: "d_le_5" as const,
    label: "D <= 5m",
    minDiameter: "0",
    maxDiameter: "5",
  },
  {
    key: "d_5_56" as const,
    label: "5m < D <= 5.6m",
    minDiameter: "5",
    maxDiameter: "5.6",
  },
  {
    key: "d_gt_56" as const,
    label: "D > 5.6m",
    minDiameter: "5.6",
    maxDiameter: "99",
  },
] as const;

const DOOR_FRAME_CONDITIONS = [
  "Base Price",
  "Coating / Painting",
  "Raw Material Surcharge",
  "Welding / Assembly",
  "Transport / Packaging",
  "Custom..."
];

const AVAILABLE_STEEL_GRADES = ["S355M", "S355ML", "S420M", "S460M", "S500M", "S355J2+N", "S355NL"];
const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];
const PAYMENT_TERMS = ["Net 30 days", "Net 45 days", "Net 60 days", "EOM + 30 days", "EOM + 45 days", "EOM + 60 days", "120 Days after arrival", "Advance Payment", "LC at sight"];

function CountrySelectorPopover({
  selectedCountries,
  onChange,
  lang,
}: {
  selectedCountries: string[];
  onChange: (countries: string[]) => void;
  lang: string;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const filteredCountries = useMemo(() => {
    if (!searchTerm.trim()) return Object.entries(COUNTRY_NAMES);
    const lower = searchTerm.toLowerCase();
    return Object.entries(COUNTRY_NAMES).filter(([code, name]) =>
      (name as string).toLowerCase().includes(lower) || code.toLowerCase().includes(lower)
    );
  }, [searchTerm]);

  return (
    <div className="space-y-1">
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={cn(
              "h-8 w-full min-w-[130px] justify-between px-2 text-[11px] font-normal border-input bg-white hover:bg-slate-50",
              selectedCountries.length === 0 && "text-muted-foreground/70"
            )}
          >
            <span className="truncate text-left">
              {selectedCountries.length === 0 ? (
                <span className="italic">
                  {lang === "es" ? "Seleccionar países..." : "Select countries..."}
                </span>
              ) : (
                selectedCountries.map(code => COUNTRY_NAMES[code] || code).join(", ")
              )}
            </span>
            <ChevronDown className="h-3 w-3 opacity-50 shrink-0 ml-1" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[280px] p-2.5 shadow-lg z-[220]" align="start">
          <div className="flex items-center justify-between gap-1 mb-2 px-0.5">
            <span className="text-[11px] font-semibold text-muted-foreground">
              {lang === "es" ? "Países destino" : "Destination countries"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="text-[10.5px] text-primary hover:underline font-semibold cursor-pointer"
                onClick={() => onChange(Object.keys(COUNTRY_NAMES))}
              >
                {lang === "es" ? "Todos" : "All"}
              </button>
              {selectedCountries.length > 0 && (
                <button
                  type="button"
                  className="text-[10.5px] text-muted-foreground hover:text-destructive cursor-pointer"
                  onClick={() => onChange([])}
                >
                  {lang === "es" ? "Limpiar" : "Clear"}
                </button>
              )}
            </div>
          </div>
          <div className="mb-2">
            <Input
              placeholder={lang === "es" ? "Buscar país..." : "Search country..."}
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="h-7 text-[11.5px]"
            />
          </div>
          <div className="max-h-[200px] overflow-y-auto space-y-0.5 pr-1">
            {filteredCountries.length === 0 ? (
              <p className="text-[11px] text-muted-foreground text-center py-2">
                {lang === "es" ? "No se encontraron países" : "No countries found"}
              </p>
            ) : (
              filteredCountries.map(([code, name]) => {
                const isSelected = selectedCountries.includes(code);
                return (
                  <label
                    key={code}
                    className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted/80 rounded cursor-pointer text-[11.5px]"
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={(checked) => {
                        const next = checked
                          ? [...selectedCountries, code]
                          : selectedCountries.filter(c => c !== code);
                        onChange(next);
                      }}
                    />
                    <span className="truncate">{name as string}</span>
                    {isSelected && <span className="ml-auto text-[10px] text-primary font-bold">{code}</span>}
                  </label>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
      {selectedCountries.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selectedCountries.map(code => (
            <span key={code} className="inline-flex items-center gap-0.5 bg-primary/10 text-primary text-[10px] font-medium px-1.5 py-0.5 rounded">
              {COUNTRY_NAMES[code] || code}
              <button
                type="button"
                onClick={() => onChange(selectedCountries.filter(c => c !== code))}
                className="hover:text-destructive ml-0.5 cursor-pointer"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================
// New Contract Dialog
// ============================================================
function NewContractDialog({ onAdd, contracts, manufacturersDb = [], suppliersDb = [] }: { onAdd: (c: Contract) => void, contracts: Contract[], manufacturersDb?: { id: string, name: string, country: string, region: string }[], suppliersDb?: any[] }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [country, setCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const steps = ["general", "pricing", "logistics", "technical"];

  const [volume, setVolume] = useState("");
  const [volumeUnit, setVolumeUnit] = useState<"sets" | "kg">("sets");
  const [orderCutOff, setOrderCutOff] = useState("");
  const [productionTime, setProductionTime] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [draftRegionalMatrix, setDraftRegionalMatrix] = useState<Record<string, {
    regionName: string;
    countries?: string[];
    currency: string;
    excludedMfrs?: string[];
    selectedMfrs?: string[];
    mfrRoutes?: Record<string, { id: string; name: string; weeks: number | ""; mode: string; cost?: number | "" }[]>;
    routes?: { id: string; name: string; weeks: number | ""; mode: string; cost?: number | "" }[];
  }>>({});

  const matchedSupplier = suppliersDb?.find(s => s.name === supplier);
  const derivedComponentType = matchedSupplier?.componentType || "flanges";


  const addRegion = (r: string) => {
    if (!r) return;
    const id = Math.random().toString(36).substr(2,9);
    setDraftRegionalMatrix(prev => ({ ...prev, [id]: { regionName: r, countries: [], currency: "EUR", selectedMfrs: [], mfrRoutes: {}, routes: [] } }));
  };
  
  const removeRegion = (r: string) => {
    const next = { ...draftRegionalMatrix };
    delete next[r];
    setDraftRegionalMatrix(next);
  };


  const preventInvalidNumberKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['e', 'E', '+', '-'].includes(e.key)) {
      e.preventDefault();
    }
  };
  
  const [incoterm, setIncoterm] = useState("FCA");
  const [incotermScope, setIncotermScope] = useState<"global" | "region" | "manufacturer">("global");
  const isGlobalIncoterm = incotermScope === "global";
    const [flangeTypes, setSteelGrades] = useState<string[]>([]);
  const [newGradeInput, setNewGradeInput] = useState("");
    const [currencies, setCurrencies] = useState([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", minDiameter: 0, maxDiameter: 5 }]);

  const [hasQuotas, setHasQuotas] = useState(false);
  const [monthlyQuotas, setMonthlyQuotas] = useState<MonthlyQuota[]>([]);

  const addQuota = () => {
    const nextMonth = monthlyQuotas.length > 0 
      ? new Date(new Date(monthlyQuotas[monthlyQuotas.length - 1].month + "-01").setMonth(new Date(monthlyQuotas[monthlyQuotas.length - 1].month + "-01").getMonth() + 1)).toISOString().slice(0, 7)
      : "2026-01";
    setMonthlyQuotas([...monthlyQuotas, { month: nextMonth, maxTonnage: 1000, consumed: 0, regionScope: "Global" }]);
  };
  const updateQuota = (index: number, field: keyof MonthlyQuota, value: string | number) => {
    const newQuotas = [...monthlyQuotas];
    newQuotas[index] = { ...newQuotas[index], [field]: value };
    setMonthlyQuotas(newQuotas);
  };
  const removeQuota = (index: number) => {
    setMonthlyQuotas(monthlyQuotas.filter((_, i) => i !== index));
  };

  const toggleSteelGrade = (grade: string) => {
    setSteelGrades(prev => prev.includes(grade) ? prev.filter(g => g !== grade) : [...prev, grade]);
  };
  const [additionalConditions, setAdditionalConditions] = useState("");

  const [diameterGroups, setDiameterGroups] = useState<{
    id: string;
    rangeKey?: string;
    minDiameter: string;
    maxDiameter: string;
    isTiered?: boolean;
    items: { 
      id: string; 
      currency: string; 
      currencySecondary?: string;
      basePrice: string; 
      basePriceSecondary?: string;
      type: string; 
      conditions: string; 
      incoterm: string;
      thresholdSets?: number | string;
      tierLabel?: string;
      tierIndex?: number;
      applicableCountries?: string[];
      prices?: { id: string; amount: string; currency: string; applicableCountries: string[] }[];
    }[];
  }[]>([{
    id: crypto.randomUUID(),
    rangeKey: "d_le_5",
    minDiameter: "0",
    maxDiameter: "5",
    isTiered: false,
    items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", applicableCountries: [], prices: [{ id: crypto.randomUUID(), amount: "", currency: "EUR", applicableCountries: [] }] }]
  }]);

  const addSpecificDiameterRange = (optionKey: "d_le_5" | "d_5_56" | "d_gt_56") => {
    const opt = FLANGE_DIAMETER_OPTIONS.find(o => o.key === optionKey);
    if (!opt) return;
    if (diameterGroups.some(g => g.rangeKey === optionKey)) return;

    setDiameterGroups(prev => [
      ...prev,
      {
        id: crypto.randomUUID(),
        rangeKey: opt.key,
        minDiameter: opt.minDiameter,
        maxDiameter: opt.maxDiameter,
        isTiered: false,
        items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", applicableCountries: [], prices: [{ id: crypto.randomUUID(), amount: "", currency: "EUR", applicableCountries: [] }] }]
      }
    ]);
  };

  const addDiameterGroup = () => {
    const nextOpt = FLANGE_DIAMETER_OPTIONS.find(o => !diameterGroups.some(g => g.rangeKey === o.key));
    if (nextOpt) {
      addSpecificDiameterRange(nextOpt.key);
    }
  };

  const removeDiameterGroup = (groupId: string) => {
    setDiameterGroups(prev => prev.filter(g => g.id !== groupId));
  };

  const handleNextStep = () => {
    if (activeStep === 0) {
      if (!supplier.trim()) {
        toast.error(t("flanges.contracts.new.missingFieldsTitle"), {
          description: lang === "es" ? "Por favor selecciona un proveedor antes de continuar." : "Please select a supplier before continuing."
        });
        return;
      }
      if (!validFrom || !validUntil) {
        toast.error(t("flanges.contracts.new.missingFieldsTitle"), {
          description: lang === "es" ? "Por favor indica el periodo de validez del contrato." : "Please indicate the contract validity period."
        });
        return;
      }
    }

    if (activeStep === 1) {
      if (diameterGroups.length === 0) {
        toast.error(t("flanges.contracts.new.missingFieldsTitle"), {
          description: t("flanges.contracts.pricing.atLeastOneRequired" as never) || (lang === "es" ? "Debes añadir al menos un rango de diámetro para poder continuar." : "You must add at least one diameter range to continue.")
        });
        return;
      }

      const hasEmptyPrice = diameterGroups.some(g => 
        g.items.length === 0 || g.items.some(item => {
          if (!item.basePrice && !item.basePriceSecondary) return true;
          if (!item.conditions) return true;
          if (g.isTiered && item.thresholdSets !== undefined && (Number(item.thresholdSets) <= 0 || isNaN(Number(item.thresholdSets)))) {
            return true;
          }
          return false;
        })
      );
      if (hasEmptyPrice) {
        toast.error(t("flanges.contracts.new.missingFieldsTitle"), {
          description: lang === "es"
            ? "Todos los rangos y tramos añadidos deben tener su precio, condición y límite de sets asignados."
            : "All added ranges and tiers must have their price, condition, and sets limit assigned."
        });
        return;
      }

      const hasEmptyCountries = diameterGroups.some(g => 
        g.items.some(item => !item.applicableCountries || item.applicableCountries.length === 0)
      );
      if (hasEmptyCountries) {
        toast.error(t("flanges.contracts.new.missingFieldsTitle"), {
          description: lang === "es"
            ? "Debes seleccionar al menos un país de destino para cada tramo de volumen y regla de precio."
            : "You must select at least one destination country for each volume tier and pricing rule."
        });
        return;
      }

      // Check strictly ascending thresholds for tiered groups
      for (const g of diameterGroups) {
        if (g.isTiered) {
          const baseTiers = g.items.filter(i => i.type === "Base Price");
          const tierLevels = Array.from(new Set(baseTiers.map((i, idx) => i.tierIndex ?? idx))).sort((a, b) => a - b);
          const boundedLevels = tierLevels
            .map(lvl => {
              const item = baseTiers.find(i => (i.tierIndex ?? 0) === lvl && i.thresholdSets !== undefined && i.thresholdSets !== null);
              return item ? { tierIndex: lvl, label: item.tierLabel, threshold: Number(item.thresholdSets) } : null;
            })
            .filter((x): x is { tierIndex: number; label: string | undefined; threshold: number } => x !== null);

          for (let b = 1; b < boundedLevels.length; b++) {
            const prevT = boundedLevels[b - 1].threshold;
            const curT = boundedLevels[b].threshold;
            if (curT <= prevT) {
              toast.error(lang === "es" ? "Límites de tramos inconsistentes" : "Inconsistent tier limits", {
                description: lang === "es"
                  ? `El límite de ${boundedLevels[b].label || `Tramo ${b + 1}`} (${curT} sets) debe ser estrictamente mayor que el anterior (${prevT} sets).`
                  : `The limit of ${boundedLevels[b].label || `Tier ${b + 1}`} (${curT} sets) must be strictly greater than the previous (${prevT} sets).`
              });
              return;
            }
          }
        }
      }
    }

    setActiveStep(prev => prev + 1);
  };

  const recalibrateTiers = (items: {
    id: string;
    currency: string;
    basePrice: string;
    type: string;
    conditions: string;
    incoterm: string;
    thresholdSets?: number | string;
    tierLabel?: string;
    tierIndex?: number;
    applicableCountries?: string[];
  }[]) => {
    const baseTiers = items.filter(i => i.type === "Base Price");
    const otherItems = items.filter(i => i.type !== "Base Price");
    if (baseTiers.length === 0) return items;

    const tierLevels = Array.from(new Set(baseTiers.map((i, idx) => i.tierIndex ?? idx))).sort((a, b) => a - b);
    const n = tierLevels.length;
    if (n < 2) return items;

    const levelThresholds: Record<number, number | undefined> = {};
    tierLevels.forEach((lvl, pos) => {
      if (pos === n - 1) {
        levelThresholds[lvl] = undefined;
      } else {
        const itemWithThreshold = baseTiers.find(i => (i.tierIndex ?? 0) === lvl && Number(i.thresholdSets) > 0);
        const prevLvl = pos > 0 ? tierLevels[pos - 1] : null;
        const prevT = prevLvl !== null ? (levelThresholds[prevLvl] || 100) : 0;
        const t = itemWithThreshold ? Number(itemWithThreshold.thresholdSets) : prevT + 100;
        levelThresholds[lvl] = t > prevT ? t : prevT + 100;
      }
    });

    const calibrated = baseTiers.map(item => {
      const lvl = item.tierIndex ?? 0;
      const pos = tierLevels.indexOf(lvl);
      const prevLvl = pos > 0 ? tierLevels[pos - 1] : null;
      const prevT = prevLvl !== null ? (levelThresholds[prevLvl] || 0) : 0;
      const curT = levelThresholds[lvl];

      if (pos === 0) {
        const t = curT || 100;
        return {
          ...item,
          tierIndex: lvl,
          thresholdSets: t,
          tierLabel: `Tier 1 (≤ ${t} sets)`,
          conditions: (!item.conditions || item.conditions.startsWith("Initial") || item.conditions.startsWith("Tier 1") || item.conditions === "Base Price") 
            ? `Initial ${t} sets` 
            : item.conditions
        };
      } else if (pos === n - 1) {
        return {
          ...item,
          tierIndex: lvl,
          thresholdSets: undefined,
          tierLabel: `Tier ${pos + 1} (> ${prevT} sets)`,
          conditions: (!item.conditions || item.conditions.startsWith("Remaining") || item.conditions.startsWith("Tier ")) 
            ? `Remaining volume (> ${prevT} sets)` 
            : item.conditions
        };
      } else {
        return {
          ...item,
          tierIndex: lvl,
          thresholdSets: curT,
          tierLabel: `Tier ${pos + 1} (${prevT} - ${curT} sets)`,
          conditions: (!item.conditions || item.conditions.startsWith("Volume") || item.conditions.startsWith("Tier ")) 
            ? `Volume ${prevT} - ${curT} sets` 
            : item.conditions
        };
      }
    });

    return [...calibrated, ...otherItems];
  };

  const toggleGroupTiered = (groupId: string) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      const willBeTiered = !g.isTiered;
      if (willBeTiered) {
        const existingBase = g.items.find(i => i.type === "Base Price");
        const existingPrices = existingBase?.prices && existingBase.prices.length > 0
          ? existingBase.prices.map(p => ({ ...p, id: crypto.randomUUID() }))
          : [{ id: crypto.randomUUID(), amount: existingBase?.basePrice || "", currency: existingBase?.currency || "EUR", applicableCountries: existingBase?.applicableCountries || [] }];
        const otherItems = g.items.filter(i => i.type !== "Base Price");
        
        const tier1Item = {
          id: crypto.randomUUID(),
          currency: "EUR",
          basePrice: "",
          type: "Base Price",
          conditions: "Initial 100 sets",
          incoterm: "",
          thresholdSets: 100,
          tierLabel: "Tier 1 (≤ 100 sets)",
          tierIndex: 0,
          applicableCountries: [],
          prices: existingPrices
        };
        const tier2Item = {
          id: crypto.randomUUID(),
          currency: "EUR",
          basePrice: "",
          type: "Base Price",
          conditions: "Remaining volume (> 100 sets)",
          incoterm: "",
          thresholdSets: undefined,
          tierLabel: "Tier 2 (> 100 sets)",
          tierIndex: 1,
          applicableCountries: [],
          prices: [{ id: crypto.randomUUID(), amount: "", currency: "EUR", applicableCountries: [] }]
        };
        return {
          ...g,
          isTiered: true,
          items: [tier1Item, tier2Item, ...otherItems]
        };
      } else {
        const tier1 = g.items.find(i => i.type === "Base Price" && (i.tierIndex === 0 || i.thresholdSets !== undefined));
        const otherItems = g.items.filter(i => !(i.type === "Base Price" && (i.thresholdSets !== undefined || i.tierLabel?.includes("Tier") || i.tierIndex !== undefined)));
        const flatBase = {
          id: crypto.randomUUID(),
          currency: tier1?.currency || "EUR",
          basePrice: tier1?.basePrice || "",
          type: "Base Price",
          conditions: "Base Price",
          incoterm: "",
          applicableCountries: tier1?.applicableCountries ? [...tier1.applicableCountries] : [],
          prices: tier1?.prices && tier1.prices.length > 0
            ? tier1.prices.map(p => ({ ...p, id: crypto.randomUUID() }))
            : [{ id: crypto.randomUUID(), amount: "", currency: "EUR", applicableCountries: [] }]
        };
        return {
          ...g,
          isTiered: false,
          items: [flatBase, ...otherItems]
        };
      }
    }));
  };

  const addTierToGroup = (groupId: string) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      const baseTiers = g.items.filter(i => i.type === "Base Price");
      const otherItems = g.items.filter(i => i.type !== "Base Price");
      const tierLevels = Array.from(new Set(baseTiers.map((i, idx) => i.tierIndex ?? idx))).sort((a, b) => a - b);
      const n = tierLevels.length;
      const lastLevel = tierLevels[n - 1] ?? (n - 1);
      const nextLevel = lastLevel + 1;
      const baseCur = baseTiers[0]?.currency || "EUR";

      const prevBoundedThreshold = n >= 2 
        ? Number(baseTiers.find(i => (i.tierIndex ?? 0) === tierLevels[n - 2])?.thresholdSets) || 100
        : 100;
      const nextThreshold = prevBoundedThreshold + 100;

      const updatedBaseTiers = baseTiers.map(i => {
        if ((i.tierIndex ?? 0) === lastLevel) {
          return {
            ...i,
            thresholdSets: nextThreshold,
            tierLabel: `Tier ${n} (${prevBoundedThreshold} - ${nextThreshold} sets)`,
            conditions: (!i.conditions || i.conditions.startsWith("Remaining") || i.conditions.startsWith("Tier ")) 
              ? `Volume ${prevBoundedThreshold} - ${nextThreshold} sets` 
              : i.conditions
          };
        }
        return i;
      });

      const newFinalTier = {
        id: crypto.randomUUID(),
        currency: baseCur,
        basePrice: "",
        type: "Base Price",
        conditions: `Remaining volume (> ${nextThreshold} sets)`,
        incoterm: "",
        thresholdSets: undefined,
        tierLabel: `Tier ${n + 1} (> ${nextThreshold} sets)`,
        tierIndex: nextLevel,
        applicableCountries: [],
        prices: [{ id: crypto.randomUUID(), amount: "", currency: "EUR", applicableCountries: [] }]
      };

      return {
        ...g,
        items: recalibrateTiers([...updatedBaseTiers, newFinalTier, ...otherItems])
      };
    }));
  };

  const removeTierFromGroup = (groupId: string, tierIndex: number) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      const baseTiers = g.items.filter(i => i.type === "Base Price");
      const tierLevels = Array.from(new Set(baseTiers.map((i, idx) => i.tierIndex ?? idx))).sort((a, b) => a - b);
      if (tierLevels.length <= 2) return g;
      const otherItems = g.items.filter(i => i.type !== "Base Price");

      const remainingBaseTiers = baseTiers.filter(i => (i.tierIndex ?? 0) !== tierIndex);
      const remainingLevels = Array.from(new Set(remainingBaseTiers.map((i, idx) => i.tierIndex ?? idx))).sort((a, b) => a - b);
      const reindexedBaseTiers = remainingBaseTiers.map(item => ({
        ...item,
        tierIndex: remainingLevels.indexOf(item.tierIndex ?? 0)
      }));

      return {
        ...g,
        items: recalibrateTiers([...reindexedBaseTiers, ...otherItems])
      };
    }));
  };

  const updateTierThreshold = (groupId: string, tierIndex: number, newThreshold: number) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      const baseTiers = [...g.items.filter(i => i.type === "Base Price")];
      const otherItems = g.items.filter(i => i.type !== "Base Price");

      const updatedBaseTiers = baseTiers.map(item => {
        if ((item.tierIndex ?? 0) === tierIndex) {
          return {
            ...item,
            thresholdSets: newThreshold
          };
        }
        return item;
      });

      return {
        ...g,
        items: recalibrateTiers([...updatedBaseTiers, ...otherItems])
      };
    }));
  };

  const addPriceEntryToTierItem = (groupId: string, itemId: string) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        items: g.items.map(item => {
          if (item.id !== itemId) return item;
          const currentPrices = item.prices || [];
          const firstCur = currentPrices[0]?.currency || "EUR";
          const nextCur = firstCur === "EUR" ? "USD" : "EUR";
          return {
            ...item,
            prices: [...currentPrices, { id: crypto.randomUUID(), amount: "", currency: nextCur, applicableCountries: [] }]
          };
        })
      };
    }));
  };

  const removePriceEntryFromTierItem = (groupId: string, itemId: string, priceId: string) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        items: g.items.map(item => {
          if (item.id !== itemId) return item;
          return {
            ...item,
            prices: (item.prices || []).filter(p => p.id !== priceId)
          };
        })
      };
    }));
  };

  const updatePriceEntryInTierItem = (groupId: string, itemId: string, priceId: string, field: "amount" | "currency" | "applicableCountries", value: any) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      return {
        ...g,
        items: g.items.map(item => {
          if (item.id !== itemId) return item;
          return {
            ...item,
            prices: (item.prices || []).map(p => p.id !== priceId ? p : { ...p, [field]: value })
          };
        })
      };
    }));
  };

  const addRegionalPriceToTier = (groupId: string, tierIndex: number) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      const baseTiers = g.items.filter(i => i.type === "Base Price");
      const sampleItem = baseTiers.find(i => (i.tierIndex ?? 0) === tierIndex);
      if (!sampleItem) return g;
      const currentPrices = sampleItem.prices || [];
      const firstCur = currentPrices[0]?.currency || "EUR";
      const nextCur = firstCur === "EUR" ? "USD" : "EUR";
      return {
        ...g,
        items: g.items.map(item => {
          if (item.id !== sampleItem.id) return item;
          return {
            ...item,
            prices: [...(item.prices || []), { id: crypto.randomUUID(), amount: "", currency: nextCur, applicableCountries: [] }]
          };
        })
      };
    }));
  };


  const removeRegionalPriceFromTier = (groupId: string, itemId: string) => {
    setDiameterGroups(prev => prev.map(g => {
      if (g.id !== groupId) return g;
      const baseTiers = g.items.filter(i => i.type === "Base Price");
      const targetItem = baseTiers.find(i => i.id === itemId);
      if (!targetItem) return g;
      const sameLevelItems = baseTiers.filter(i => (i.tierIndex ?? 0) === (targetItem.tierIndex ?? 0));
      if (sameLevelItems.length <= 1) return g;

      return {
        ...g,
        items: g.items.filter(i => i.id !== itemId)
      };
    }));
  };

  const addGroupItem = (groupId: string) => {
    setDiameterGroups(diameterGroups.map(g => g.id === groupId ? { ...g, items: [...g.items, { id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Alloy Surcharge", conditions: "Alloy Surcharge", incoterm: "", applicableCountries: [] }] } : g));
  };

  const updateGroupItem = (groupId: string, itemId: string, field: string, value: any) => {
    setDiameterGroups(diameterGroups.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          items: g.items.map(item => {
            if (item.id === itemId) {
              const updatedItem = { ...item, [field]: value };
              if (field === "type") {
                const isPredefined = FLANGE_CONDITIONS.includes(value) || DOOR_FRAME_CONDITIONS.includes(value);
                if (isPredefined && value !== "Custom...") {
                  updatedItem.conditions = value;
                } else if (value === "Custom...") {
                  updatedItem.conditions = "";
                }
              }
              return updatedItem;
            }
            return item;
          })
        };
      }
      return g;
    }));
  };

  const removeGroupItem = (groupId: string, itemId: string) => {
    setDiameterGroups(diameterGroups.map(g => g.id === groupId ? { ...g, items: g.items.filter(item => item.id !== itemId) } : g));
  };

  const updateGroupRange = (groupId: string, field: "minDiameter" | "maxDiameter", value: string) => {
    setDiameterGroups(diameterGroups.map(g => g.id === groupId ? { ...g, [field]: value } : g));
  };

  const isValid = Boolean(
    supplier.trim() && 
    country && 
    volume && 
    productionTime && 
    validFrom && 
    validUntil &&
        
    flangeTypes.length > 0 &&
    (!isGlobalIncoterm || incoterm) &&
    diameterGroups.length > 0 &&
    diameterGroups.every(g => 
      g.minDiameter !== "" && g.maxDiameter !== "" && g.items.length > 0 && 
      g.items.every(item => 
        item.conditions && (
          (item.prices && item.prices.length > 0 && item.prices.some(p => p.amount !== "" && parseFloat(p.amount) > 0)) ||
          (item.basePrice && parseFloat(item.basePrice) > 0)
        )
      )
    )
  );

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (isSaving) return;
    const missingFields: string[] = [];
    
    if (!supplier.trim()) missingFields.push("Supplier Name");
    if (!country) missingFields.push("Country");
    if (!volume) missingFields.push("Target Volume");
    if (!productionTime) missingFields.push("Production Time");
    if (!validFrom) missingFields.push("Valid From");
    if (!validUntil) missingFields.push("Valid Until");
    if (flangeTypes.length === 0) missingFields.push("Flange Types (Grades)");
    if (incotermScope === "global" && !incoterm) missingFields.push("Global Incoterm");
    if (!Object.keys(draftRegionalMatrix).length) {
      missingFields.push("Logistics & Allocation (At least one region must be added)");
    }
    if (diameterGroups.length === 0) {
      missingFields.push("Pricing (At least one diameter group is required)");
    } else {
      const invalidGroup = diameterGroups.some(g => 
        g.minDiameter === "" || g.maxDiameter === "" || g.items.length === 0 || 
        g.items.some(item => {
          if (item.prices && item.prices.length > 0) {
            return !item.conditions || !item.prices.some(p => p.amount !== "" && parseFloat(p.amount) > 0);
          }
          return (!item.basePrice && !item.basePriceSecondary) || !item.conditions;
        })
      );
      if (invalidGroup) missingFields.push("Pricing (All diameter groups must have limits, conditions, and valid prices)");
    }

    if (missingFields.length > 0) {
      toast.error(t("flanges.contracts.new.missingFieldsTitle"), {
        description: "Please review all steps. Ensure all mandatory fields (*) are filled:\n\n- " + missingFields.join("\n- ")
      });
      return;
    }

    const cleanSupplier = supplier.replace(/\s+/g, "");
    let yearStr = "2026";
    if (validFrom.includes("/")) yearStr = validFrom.split("/")[2] || "2026";
    else if (validFrom.includes("-")) yearStr = validFrom.split("-")[0] || "2026";
    
    const supplierYearContracts = contracts.filter(c => c.contractName && c.contractName.startsWith(`${cleanSupplier}-${yearStr}-`));
    const sequenceNum = (supplierYearContracts.length + 1).toString().padStart(2, '0');

    const formatDateForSave = (d: string) => {
      if (d.includes("/")) {
        const parts = d.split("/");
        if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
      }
      return d;
    };

    const volNum = parseInt(volume) || (volumeUnit === "sets" ? 500 : 50000);
    const targetSets = derivedComponentType === "door_frames" || volumeUnit === "sets" ? volNum : Math.round(volNum / 50000);
    const targetKg = volumeUnit === "sets" ? volNum * 50000 : volNum;

    const newContract: Contract = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      contractName: `${cleanSupplier}-${yearStr}-${sequenceNum}`,
      supplierName: supplier,
      supplierCountry: country || "XX",
      status: "active",
      year: parseInt(yearStr) || 2026,
      componentType: derivedComponentType,
      targetVolumeKg: targetKg,
      consumedVolumeKg: 0,
      targetVolumeSets: targetSets,
      consumedVolumeSets: 0,
      currencies: diameterGroups.flatMap(g => 
        g.items.flatMap(item => {
          // New: use prices array if available
          if (item.prices && item.prices.length > 0) {
            const entries = item.prices
              .filter(p => p.amount !== "" && parseFloat(p.amount) > 0)
              .map(p => ({
                type: item.type,
                currency: p.currency,
                basePrice: parseFloat(p.amount) || 0,
                conditions: item.conditions || "Precio base",
                incoterm: item.incoterm || undefined,
                minDiameter: parseFloat(g.minDiameter) || 0,
                maxDiameter: parseFloat(g.maxDiameter) || 0,
                thresholdSets: item.thresholdSets !== undefined && item.thresholdSets !== null && item.thresholdSets !== "" ? parseFloat(item.thresholdSets.toString()) : undefined,
                tierLabel: item.tierLabel || undefined,
                applicableCountries: p.applicableCountries || [],
              }));
            if (entries.length > 0) return entries;
          }
          // Surcharges or single-price items
          if (item.basePrice && parseFloat(item.basePrice) > 0) {
            return [{
              type: item.type,
              currency: item.currency || "EUR",
              basePrice: parseFloat(item.basePrice) || 0,
              conditions: item.conditions || item.type,
              incoterm: item.incoterm || undefined,
              minDiameter: parseFloat(g.minDiameter) || 0,
              maxDiameter: parseFloat(g.maxDiameter) || 0,
              thresholdSets: item.thresholdSets !== undefined && item.thresholdSets !== null && item.thresholdSets !== "" ? parseFloat(item.thresholdSets.toString()) : undefined,
              tierLabel: item.tierLabel || undefined,
              applicableCountries: item.applicableCountries || [],
            }];
          }
          // Fallback only for Base Price if no price was entered
          if (item.type === "Base Price") {
            return [{
              type: item.type,
              currency: item.currency || "EUR",
              basePrice: 0,
              conditions: item.conditions || "Precio base",
              incoterm: item.incoterm || undefined,
              minDiameter: parseFloat(g.minDiameter) || 0,
              maxDiameter: parseFloat(g.maxDiameter) || 0,
              thresholdSets: item.thresholdSets !== undefined && item.thresholdSets !== null && item.thresholdSets !== "" ? parseFloat(item.thresholdSets.toString()) : undefined,
              tierLabel: item.tierLabel || undefined,
              applicableCountries: item.applicableCountries || [],
            }];
          }
          return [];
        })
      ),
      primaryCurrency: diameterGroups[0]?.items.find(item => item.type === "Base Price")?.prices?.[0]?.currency || diameterGroups[0]?.items.find(item => item.type === "Base Price")?.currency || "EUR",
      validFrom: formatDateForSave(validFrom) || "2026-07-01",
      validUntil: formatDateForSave(validUntil) || "2027-06-30",
      productionTimeWeeks: parseInt(productionTime) || 4,
      orderCutOffDate: orderCutOff || undefined,
      ...(incotermScope === "global" ? { globalIncoterm: incoterm || "FCA", incoterm: incoterm || "FCA" } : {}),
      incotermScope: incotermScope,
      surcharges: [],
      notes: additionalConditions || undefined,
      allowedManufacturers: Object.entries(draftRegionalMatrix).flatMap(([region, pricing]) => {
        const allFactoriesInRegion = (manufacturersDb || []).filter((m: any) => isManufacturerInRegion(m, pricing.regionName));
        const selected = pricing.selectedMfrs !== undefined 
          ? pricing.selectedMfrs 
          : allFactoriesInRegion.filter((m: any) => !pricing.excludedMfrs?.includes(m.name)).map((m: any) => m.name);
        const keptFactories = allFactoriesInRegion.filter((m: any) => selected.includes(m.name));

        return keptFactories.map(m => {
          const mfrKey = m.name;
          const mRoutes = pricing.mfrRoutes?.[mfrKey] || pricing.routes || [];
          const validRoutes = mRoutes.filter((rt: any) => rt.name && rt.weeks !== "").map((rt: any) => ({
            id: rt.id,
            name: rt.name,
            mode: rt.mode as any,
            weeks: Number(rt.weeks),
            cost: rt.cost !== "" && rt.cost !== undefined ? Number(rt.cost) : undefined,
            currency: rt.currency || "EUR",
          }));
          const firstTransit = validRoutes[0]?.weeks || (mRoutes[0]?.weeks ? Number(mRoutes[0].weeks) : undefined);
          const firstCost = validRoutes[0]?.cost || 0;
          const firstCurrency = validRoutes[0]?.currency || "EUR";
          const cName = (COUNTRY_NAMES as Record<string, string>)[m.country?.toUpperCase()] || m.country;

          const effMfrIncoterm = incotermScope === "manufacturer"
            ? (pricing.mfrIncoterms?.[m.name] || pricing.incoterm || incoterm || "FCA")
            : incotermScope === "region"
              ? (pricing.incoterm || incoterm || "FCA")
              : (incoterm || "FCA");

          return {
            region: pricing.regionName,
            countries: [cName],
            manufacturerId: m.name,
            transitTimeWeeks: firstTransit,
            routes: validRoutes,
            freightCost: firstCost,
            freightCosts: firstCost > 0 ? [{ minDiameter: 0, maxDiameter: 10, cost: firstCost, dapCost: firstCost, exwCost: 0 }] : [],
            freightCurrency: firstCurrency,
            incoterm: effMfrIncoterm,
          };
        });
      }),
      flangeTypes: flangeTypes.length > 0 ? flangeTypes : ["S355M"],
      monthlyQuotas: hasQuotas ? monthlyQuotas.map(q => ({
        month: q.month,
        maxTonnage: Number(q.maxTonnage) || 0,
        consumed: Number(q.consumed) || 0,
        regionScope: q.regionScope || "Global",
      })) : [],
      consumptionHistory: [],
      negotiations: [
        { id: `N-${Date.now()}`, date: new Date().toISOString().slice(0, 10), description: additionalConditions ? `${t("flanges.contracts.new.draftCreated")} ${supplier}\n\n${t("flanges.contracts.new.additionalNotes")} ${additionalConditions}` : `${t("flanges.contracts.new.draftCreated")} ${supplier}`, year: 2026, outcome: "pending" },
      ],
    };

    try {
      setIsSaving(true);
      const res = await createFlangesContract({ data: newContract as any });
      newContract.id = res.id;
      onAdd(newContract);
      setOpen(false);
      setSupplier(""); setCountry(""); setVolume(""); setVolumeUnit("sets"); setIncoterm("FCA"); setIncotermScope("global");
      setDiameterGroups([{ id: crypto.randomUUID(), rangeKey: "d_le_5", minDiameter: "0", maxDiameter: "5", items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }] }]);
      setHasQuotas(false); setMonthlyQuotas([]);
      setAdditionalConditions(""); setProductionTime("4");
      setSteelGrades([]); setNewGradeInput("");
    } catch (e: any) {
      console.error("Save Contract Error:", e);
      toast.error(e?.message || t("flanges.contracts.wizard.errorSaving"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddGrade = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newGradeInput.trim()) {
      e.preventDefault();
      const grade = newGradeInput.trim().toUpperCase();
      if (!flangeTypes.includes(grade)) {
        setSteelGrades([...flangeTypes, grade]);
      }
      setNewGradeInput("");
    }
  };

  const selectedSupplierData = suppliersDb.find(x => x.name === supplier);
  const allowedCountries = selectedSupplierData?.contacts ? Array.from(new Set(selectedSupplierData.contacts.map((c: any) => c.country))) : [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-primary text-primary-foreground gap-2 h-9 text-[13px] shadow-sm font-medium">
          <Plus className="w-4 h-4" /> {t("flanges.contracts.new.btn")}
        </Button>
      </DialogTrigger>
      <DialogContent 
        className="sm:max-w-[950px] max-h-[90vh] h-[90vh] overflow-hidden p-0 flex flex-col"
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <div className="px-8 pt-6 pb-4 shrink-0">
          <div className="flex gap-2 mb-6 w-full">
            {steps.map((step, idx) => (
              <div 
                key={step} 
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-all duration-300",
                  idx <= activeStep ? "bg-primary" : "bg-muted/50"
                )} 
              />
            ))}
          </div>
          <DialogTitle className="text-2xl font-bold tracking-tight">{t("flanges.contracts.new.title")}</DialogTitle>
          <DialogDescription className="text-muted-foreground mt-1 text-[14px]">{t("flanges.contracts.new.subtitle")}</DialogDescription>
        </div>

        <Tabs 
          value={steps[activeStep]} 
          onValueChange={(v) => {
            const targetIdx = steps.indexOf(v);
            if (targetIdx > 1 && diameterGroups.length === 0) {
              toast.error(t("flanges.contracts.new.missingFieldsTitle"), {
                description: t("flanges.contracts.pricing.atLeastOneRequired" as never) || "Debes añadir al menos un rango de diámetro para poder continuar."
              });
              return;
            }
            setActiveStep(targetIdx);
          }} 
          className="w-full flex flex-col flex-1 overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto px-8 py-4 bg-background">
            <TabsContent value="general" className="m-0 space-y-8 max-w-3xl">
              
              {/* SUPPLIER INFORMATION */}
              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">{t("flanges.contracts.new.supplierInfo")}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">
                      {t("flanges.contracts.new.supplier")} <span className="text-danger">*</span>
                    </Label>
                    <select
                      value={supplier}
                      onChange={e => {
                        const val = e.target.value;
                        setSupplier(val);
                        const s = suppliersDb.find(x => x.name === val);
                        if (s && s.contacts && s.contacts.length > 0) {
                          setCountry(s.contacts[0].country);
                        } else {
                          setCountry("");
                        }
                      }}
                      className="h-10 rounded-md border border-input bg-background px-3 text-[13px] focus:ring-1 focus:ring-primary/30"
                    >
                      <option value="">{t("flanges.contracts.new.supplierSearchPlaceholder")}</option>
                      {suppliersDb.map(s => (
                        <option key={s.id} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                    <p className="text-[12px] text-muted-foreground">{t("flanges.contracts.new.supplierTypeHelp")}</p>
                  </div>

                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">Component type <span className="text-danger">*</span></Label>
                    <div className="flex h-10 w-full rounded-md border border-input bg-muted/30 px-3 py-2 text-[13px] items-center text-muted-foreground font-medium">
                      {supplier ? (derivedComponentType === "door_frames" ? "Door Frame" : "Flange") : "Select component type"}
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("flanges.contracts.new.country")} <span className="text-danger">*</span></Label>
                    <select
                      value={country}
                      onChange={e => setCountry(e.target.value)}
                      className="w-full h-10 rounded-md border border-input bg-background px-3 text-[13px] font-normal disabled:opacity-50 disabled:cursor-not-allowed focus:ring-1 focus:ring-primary/30"
                      disabled={!supplier || allowedCountries.length <= 1}
                    >
                      {!supplier && <option value="">Select country</option>}
                      {allowedCountries.map((code: any) => (
                        <option key={code} value={code}>{COUNTRY_NAMES[code] || code}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* CONTRACT PERIOD */}
              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">Contract Period</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("flanges.contracts.new.validFrom")} <span className="text-danger">*</span></Label>
                    <div className="relative">
                      <Input type="text" placeholder="DD/MM/YYYY" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30 pl-3 pr-10" />
                      <Calendar className="w-4 h-4 text-muted-foreground absolute right-3 top-3" />
                    </div>
                    <p className="text-[12px] text-muted-foreground">Agreement start date</p>
                  </div>
                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("flanges.contracts.new.validUntil")} <span className="text-danger">*</span></Label>
                    <div className="relative">
                      <Input type="text" placeholder="DD/MM/YYYY" value={validUntil} onChange={e => setValidUntil(e.target.value)} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30 pl-3 pr-10" />
                      <Calendar className="w-4 h-4 text-muted-foreground absolute right-3 top-3" />
                    </div>
                    <p className="text-[12px] text-muted-foreground">Agreement expiration</p>
                  </div>
                </div>
              </div>

              {/* VOLUME & TIMELINE */}
              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">Volume & Timeline</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                  <div className="grid gap-1.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-[14px] font-bold text-foreground">
                        {t("flanges.contracts.new.volume")} <span className="text-danger">*</span>
                      </Label>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {volumeUnit === "sets" ? (lang === "es" ? "Unidad: Sets" : "Unit: Sets") : (lang === "es" ? "Unidad: kg" : "Unit: kg")}
                      </span>
                    </div>
                    <div className="flex">
                      <Input 
                        type="number" 
                        min="0" 
                        max="9999999" 
                        value={volume} 
                        onKeyDown={preventInvalidNumberKeys} 
                        onChange={e => { if (e.target.value.length <= 7) setVolume(e.target.value); }} 
                        placeholder={volumeUnit === "sets" ? "500" : "50000"} 
                        className="h-10 text-[13px] rounded-r-none border-r-0 border-input focus:ring-1 focus:ring-primary/30 flex-1" 
                      />
                      <select
                        value={volumeUnit}
                        onChange={e => setVolumeUnit(e.target.value as "sets" | "kg")}
                        className="h-10 w-24 rounded-l-none border border-input bg-muted/30 px-2 text-[12px] font-semibold text-foreground focus:ring-1 focus:ring-primary/30 cursor-pointer"
                      >
                        <option value="sets">Sets</option>
                        <option value="kg">kg</option>
                      </select>
                    </div>
                    <p className="text-[12px] text-muted-foreground">
                      {volumeUnit === "sets" 
                        ? (lang === "es" ? "Medido en sets (el consumo se rastrea en sets y se convierte a kg según los pesos del BOM de torre)" : "Measured in sets (tracked primarily in sets; converted to kg based on tower BOM weights)")
                        : (lang === "es" ? "Medido en kg (peso total del acuerdo marco)" : "Measured in kg (total agreement weight)")}
                    </p>
                  </div>
                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("flanges.contracts.new.productionTime")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" value={productionTime} onKeyDown={preventInvalidNumberKeys} onChange={e => setProductionTime(e.target.value)} placeholder="4" className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" />
                    <p className="text-[12px] text-muted-foreground">Lead time from order</p>
                  </div>
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("flanges.contracts.new.orderCutOff")}</Label>
                    <div className="relative max-w-[calc(50%-12px)]">
                      <select
                        value={orderCutOff}
                        onChange={e => setOrderCutOff(e.target.value)}
                        className="w-full h-10 rounded-md border border-input bg-background px-3 text-[13px] font-normal focus:ring-1 focus:ring-primary/30"
                      >
                        <option value="">Select day...</option>
                        {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                          <option key={day} value={day.toString()}>{day}</option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[12px] text-muted-foreground">Optional: last date to place orders</p>
                  </div>
                </div>
              </div>
            </TabsContent>


            <TabsContent value="pricing" className="m-0 space-y-6">
              <div className="max-w-4xl space-y-8">
                {/* Header Section */}
                <div className="space-y-1">
                  <h2 className="text-2xl font-bold tracking-tight">{t("flanges.contracts.new.pricing")}</h2>
                  <p className="text-sm text-muted-foreground">{t("flanges.contracts.new.pricingDesc")}</p>
                </div>

                {/* Sub-Header Section */}
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      {t("flanges.contracts.pricing.diameterRanges" as never) || "Diameter Ranges"}
                    </h3>
                    <Badge variant="outline" className="text-[10px] text-muted-foreground">
                      {diameterGroups.length}/3
                    </Badge>
                  </div>

                  {diameterGroups.length >= 3 ? (
                    <Button type="button" variant="outline" disabled className="h-8 text-[12px] px-3 opacity-60">
                      <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                      {t("flanges.contracts.pricing.allRangesAdded" as never) || "All ranges added (3/3)"}
                    </Button>
                  ) : (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button type="button" variant="outline" className="h-8 text-[12px] px-3 bg-background shadow-sm hover:bg-muted transition-colors cursor-pointer">
                          <Plus className="w-3.5 h-3.5 mr-1.5" /> 
                          {t("flanges.contracts.pricing.addRange" as never) || "Add diameter range"}
                          <ChevronDown className="w-3 h-3 ml-1.5 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        {FLANGE_DIAMETER_OPTIONS.map((opt) => {
                          const isAdded = diameterGroups.some(g => g.rangeKey === opt.key);
                          return (
                            <DropdownMenuItem
                              key={opt.key}
                              disabled={isAdded}
                              onClick={() => addSpecificDiameterRange(opt.key)}
                              className="flex items-center justify-between py-2 cursor-pointer"
                            >
                              <span className={cn("font-semibold text-[13px]", isAdded && "text-muted-foreground")}>
                                {opt.label}
                              </span>
                              {isAdded && (
                                <span className="text-[10px] text-muted-foreground italic">
                                  {t("flanges.contracts.pricing.alreadyAdded" as never) || "(Ya añadido)"}
                                </span>
                              )}
                            </DropdownMenuItem>
                          );
                        })}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                
                <div className="space-y-5">
                  {diameterGroups.length === 0 && (
                    <div className="text-center py-12 px-6 border-2 border-dashed border-border/80 rounded-xl bg-muted/20 space-y-3">
                      <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto text-lg font-bold">
                        !
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">
                          {t("flanges.contracts.pricing.noRangesTitle" as never) || "No hay rangos de diámetro añadidos"}
                        </p>
                        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                          {t("flanges.contracts.pricing.noRangesDesc" as never) || "Debes añadir al menos un rango de diámetro usando el botón superior antes de continuar al siguiente paso."}
                        </p>
                      </div>
                    </div>
                  )}

                  {diameterGroups.map((group) => {
                    const option = FLANGE_DIAMETER_OPTIONS.find(o => o.key === group.rangeKey || (o.minDiameter === group.minDiameter && o.maxDiameter === group.maxDiameter));
                    const rangeLabel = option 
                      ? option.label 
                      : (group.minDiameter === "5" && group.maxDiameter === "5.6" ? "5m < D <= 5.6m" : Number(group.minDiameter) >= 5.6 ? "D > 5.6m" : "D <= 5m");

                    const tierItems = group.isTiered ? group.items.filter(i => i.type === "Base Price") : [];
                    const tierLevels = group.isTiered 
                      ? Array.from(new Set(tierItems.map((i, idx) => i.tierIndex ?? idx))).sort((a, b) => a - b)
                      : [];
                    const regularItems = group.items.filter(i => i.type !== "Base Price");

                    return (
                      <div key={group.id} className="bg-background border border-border rounded-xl p-5 shadow-sm">
                        
                        {/* Card Header */}
                        <div className="flex items-center justify-between mb-4">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="text-[13px] font-bold px-3 py-1 bg-primary/5 text-primary border-primary/20">
                              {rangeLabel}
                            </Badge>
                            {group.isTiered && (
                              <Badge variant="secondary" className="text-[11px] bg-primary/10 text-primary border border-primary/20 flex items-center gap-1 font-semibold">
                                <Layers className="w-3 h-3 text-primary" />
                                {t("flanges.contracts.pricing.volumeTiers" as never) || "Tramos de Volumen"} ({tierLevels.length})
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button 
                              type="button" 
                              variant={group.isTiered ? "ghost" : "outline"} 
                              onClick={() => toggleGroupTiered(group.id)} 
                              className={cn("h-7 text-[11px] px-2.5 transition-colors cursor-pointer", group.isTiered ? "text-danger hover:bg-danger/10 hover:text-danger" : "text-primary border-primary/30 hover:bg-primary/5")}
                            >
                              <Layers className="w-3 h-3 mr-1.5" />
                              {group.isTiered 
                                ? (t("flanges.contracts.pricing.removeVolumeTier" as never) || "Volver a Precio Único")
                                : (t("flanges.contracts.pricing.addVolumeTier" as never) || "+ Añadir Tramo de Volumen")}
                            </Button>
                            <button 
                              type="button" 
                              onClick={() => removeDiameterGroup(group.id)} 
                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-1.5 rounded-md transition-colors cursor-pointer"
                              title={t("flanges.contracts.pricing.removeRange" as never) || "Eliminar este rango"}
                            >
                              <span className="sr-only">Close</span>
                              <span aria-hidden="true" className="text-lg leading-none">✕</span>
                            </button>
                          </div>
                        </div>

                        <div className="border-t border-border/40 my-4"></div>

                        {/* Volume Tiers Block if isTiered */}
                        {group.isTiered && tierLevels.length >= 2 && (
                          <div className="rounded-xl border-2 border-primary/20 bg-primary/[0.02] p-4 space-y-4 mb-4">
                            <div className="flex flex-wrap items-center justify-between pb-2 border-b border-primary/10 gap-2">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                                  <Layers className="w-4 h-4" />
                                </div>
                                <div>
                                  <h4 className="text-[13px] font-bold text-foreground">
                                    {t("flanges.contracts.pricing.volumeTiers" as never) || "Tramos de Volumen"}
                                  </h4>
                                  <p className="text-[11px] text-muted-foreground">
                                    Precios escalonados automáticos según el volumen de sets consumidos
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className="text-[11px] font-semibold text-primary border-primary/30 bg-primary/10">
                                  {tierLevels.length} {tierLevels.length === 1 ? (lang === "es" ? "Tramo" : "Tier") : (lang === "es" ? "Tramos" : "Tiers")}
                                </Badge>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => addTierToGroup(group.id)}
                                  className="h-7 text-[11px] font-semibold text-primary border-primary/40 hover:bg-primary/10 cursor-pointer shadow-2xs"
                                >
                                  <Plus className="w-3.5 h-3.5 mr-1" />
                                  {t("flanges.contracts.pricing.addAnotherTier" as never) || "Añadir Otro Tramo"}
                                </Button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {tierLevels.map((lvl, pos) => {
                                const isFirst = pos === 0;
                                const isLast = pos === tierLevels.length - 1;
                                const itemsInLevel = tierItems.filter(i => (i.tierIndex ?? 0) === lvl);
                                const firstItem = itemsInLevel[0] || tierItems[0];
                                const prevThreshold = pos > 0 
                                  ? Number(tierItems.find(i => (i.tierIndex ?? 0) === tierLevels[pos - 1])?.thresholdSets) || 0 
                                  : 0;
                                const curThreshold = firstItem?.thresholdSets;

                                return (
                                  <div key={lvl} className="bg-background rounded-lg border border-border p-3.5 space-y-3 relative shadow-xs flex flex-col justify-between">
                                    <div className="space-y-3">
                                      <div className="flex items-center justify-between pb-2 border-b border-border/50">
                                        <div className="flex items-center gap-1.5">
                                          {isFirst ? (
                                            <Badge className="bg-primary text-primary-foreground font-bold text-[11px] px-2 py-0.5">
                                              {lang === "es" ? "Tramo 1 (Inicial)" : "Tier 1 (Initial)"}
                                            </Badge>
                                          ) : isLast ? (
                                            <Badge variant="outline" className="border-primary/40 text-primary font-bold text-[11px] px-2 py-0.5 bg-primary/5">
                                              {lang === "es" ? `Tramo ${pos + 1} (Resto Volumen)` : `Tier ${pos + 1} (Remaining)`}
                                            </Badge>
                                          ) : (
                                            <Badge variant="secondary" className="font-bold text-[11px] px-2 py-0.5 border border-border/80 text-foreground">
                                              {lang === "es" ? `Tramo ${pos + 1} (Intermedio)` : `Tier ${pos + 1} (Intermediate)`}
                                            </Badge>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-1">
                                          <span className="text-[10px] text-muted-foreground font-medium">
                                            {isFirst ? `0 - ${curThreshold || 100} sets` : isLast ? `> ${prevThreshold} sets` : `${prevThreshold} - ${curThreshold || 0} sets`}
                                          </span>
                                          {tierLevels.length > 2 && (
                                            <button
                                              type="button"
                                              onClick={() => removeTierFromGroup(group.id, lvl)}
                                              className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-1 rounded-sm transition-colors cursor-pointer ml-1"
                                              title={lang === "es" ? "Eliminar este tramo completo" : "Delete this entire tier"}
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      <div>
                                        <Label className="text-[11px] font-bold text-muted-foreground block mb-1">
                                          Límite Sets {!isLast && <span className="text-danger">*</span>}
                                        </Label>
                                        {!isLast ? (
                                          <div className="relative max-w-[200px]">
                                            <Input 
                                              type="number" 
                                              min={prevThreshold + 1}
                                              value={curThreshold || ""} 
                                              onChange={e => updateTierThreshold(group.id, lvl, Number(e.target.value))}
                                              placeholder={(prevThreshold + 100).toString()} 
                                              className="h-8 text-[12px] font-semibold pr-11" 
                                            />
                                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-medium text-muted-foreground">sets</span>
                                          </div>
                                        ) : (
                                          <div className="h-8 max-w-[200px] rounded-md border border-muted bg-muted/20 px-2.5 flex items-center text-[11.5px] font-semibold text-muted-foreground">
                                            &gt; {prevThreshold} sets
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                    {(() => {
                                        const tierItem = itemsInLevel[0];
                                        if (!tierItem) return null;
                                        const priceEntries = tierItem.prices && tierItem.prices.length > 0
                                          ? tierItem.prices
                                          : [{ id: "default", amount: "", currency: "EUR", applicableCountries: [] }];
                                        return (
                                          <div className="space-y-3 pt-1">
                                            {/* Condition */}
                                            <div>
                                              <Label className="text-[10.5px] font-bold text-muted-foreground block mb-1">
                                                {t("flanges.contracts.new.cond.col.condition") || "Condición / Detalle"}
                                              </Label>
                                              <Input
                                                value={tierItem.conditions}
                                                onChange={e => updateGroupItem(group.id, tierItem.id, "conditions", e.target.value)}
                                                placeholder={`Tramo ${pos + 1}`}
                                                className="h-8 text-[11.5px] bg-white"
                                              />
                                            </div>

                                            {/* Price entries */}
                                            <div className="space-y-2">
                                              <Label className="text-[10.5px] font-bold text-foreground block">
                                                {lang === "es" ? "Precios por Moneda / País" : "Prices by Currency / Country"} <span className="text-danger">*</span>
                                              </Label>
                                              {priceEntries.map((pe) => (
                                                <div key={pe.id} className="flex items-start gap-2 p-2 rounded-lg bg-slate-50/90 border border-slate-200/80">
                                                  {/* Amount */}
                                                  <div className="w-24 shrink-0">
                                                    <Input
                                                      type="number"
                                                      step="any"
                                                      placeholder="0.00"
                                                      value={pe.amount}
                                                      onChange={e => updatePriceEntryInTierItem(group.id, tierItem.id, pe.id, 'amount', e.target.value.replace(',', '.'))}
                                                      className="h-8 text-[12px] font-semibold text-right bg-white shadow-2xs"
                                                    />
                                                  </div>
                                                  {/* Currency */}
                                                  <select
                                                    value={pe.currency}
                                                    onChange={e => updatePriceEntryInTierItem(group.id, tierItem.id, pe.id, 'currency', e.target.value)}
                                                    className="h-8 w-20 shrink-0 rounded-md border border-input bg-white px-1.5 text-[12px] font-bold cursor-pointer"
                                                  >
                                                    <option value="EUR">€/kg</option>
                                                    <option value="USD">$/kg</option>
                                                    <option value="CNY">¥/kg</option>
                                                    <option value="INR">₹/kg</option>
                                                  </select>
                                                  {/* Countries popover */}
                                                  <div className="flex-1 min-w-0">
                                                    <CountrySelectorPopover
                                                      selectedCountries={pe.applicableCountries || []}
                                                      onChange={next => updatePriceEntryInTierItem(group.id, tierItem.id, pe.id, 'applicableCountries', next)}
                                                      lang={lang}
                                                    />
                                                  </div>
                                                  {/* Remove price entry */}
                                                  {priceEntries.length > 1 && (
                                                    <button
                                                      type="button"
                                                      onClick={() => removePriceEntryFromTierItem(group.id, tierItem.id, pe.id)}
                                                      className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-1.5 rounded-md transition-colors shrink-0 mt-0.5"
                                                      title={lang === "es" ? "Eliminar esta moneda/país" : "Remove this currency/country"}
                                                    >
                                                      <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                  )}
                                                </div>
                                              ))}
                                              {/* Add currency entry */}
                                              <button
                                                type="button"
                                                onClick={() => addPriceEntryToTierItem(group.id, tierItem.id)}
                                                className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary hover:underline pt-0.5 px-1 cursor-pointer transition-colors"
                                              >
                                                <Plus className="w-3.5 h-3.5" />
                                                {lang === "es" ? "+ Agregar moneda / país a este tramo" : "+ Add currency / country to this tier"}
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })()}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Base Price Block if not tiered */}
                        {!group.isTiered && (
                          <div className="rounded-xl border border-primary/20 bg-primary/[0.02] p-4 space-y-4 mb-4">
                            <div className="flex flex-wrap items-center justify-between pb-2 border-b border-primary/10 gap-2">
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                                  €/$
                                </div>
                                <div>
                                  <h4 className="text-[13px] font-bold text-foreground">
                                    {lang === "es" ? "Precio Base" : "Base Price"}
                                  </h4>
                                  <p className="text-[11px] text-muted-foreground">
                                    {lang === "es" ? "Tarifa única por moneda y país para este rango de diámetro" : "Single rate per currency and country for this diameter range"}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {(() => {
                              const baseItem = group.items.find(i => i.type === "Base Price") || group.items[0];
                              if (!baseItem) return null;
                              const priceEntries = baseItem.prices && baseItem.prices.length > 0
                                ? baseItem.prices
                                : [{ id: "default", amount: baseItem.basePrice || "", currency: baseItem.currency || "EUR", applicableCountries: baseItem.applicableCountries || [] }];

                              return (
                                <div className="space-y-3 pt-1">
                                  <div>
                                    <Label className="text-[10.5px] font-bold text-muted-foreground block mb-1">
                                      {t("flanges.contracts.new.cond.col.condition") || "Condición / Detalle"}
                                    </Label>
                                    <Input
                                      value={baseItem.conditions === "Base Price" ? (lang === "es" ? "Precio Base" : "Base Price") : baseItem.conditions}
                                      onChange={e => updateGroupItem(group.id, baseItem.id, "conditions", e.target.value)}
                                      placeholder="Base Price"
                                      className="h-8 text-[11.5px] bg-white max-w-md"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <Label className="text-[10.5px] font-bold text-foreground block">
                                      {lang === "es" ? "Precios por Moneda / País" : "Prices by Currency / Country"} <span className="text-danger">*</span>
                                    </Label>
                                    {priceEntries.map(pe => (
                                      <div key={pe.id} className="flex items-start gap-2 p-2 rounded-lg bg-slate-50/90 border border-slate-200/80 max-w-2xl">
                                        <div className="w-24 shrink-0">
                                          <Input
                                            type="number"
                                            step="any"
                                            placeholder="0.00"
                                            value={pe.amount}
                                            onChange={e => updatePriceEntryInTierItem(group.id, baseItem.id, pe.id, 'amount', e.target.value.replace(',', '.'))}
                                            className="h-8 text-[12px] font-semibold text-right bg-white shadow-2xs"
                                          />
                                        </div>
                                        <select
                                          value={pe.currency}
                                          onChange={e => updatePriceEntryInTierItem(group.id, baseItem.id, pe.id, 'currency', e.target.value)}
                                          className="h-8 w-20 shrink-0 rounded-md border border-input bg-white px-1.5 text-[12px] font-bold cursor-pointer"
                                        >
                                          <option value="EUR">€/kg</option>
                                          <option value="USD">$/kg</option>
                                          <option value="CNY">¥/kg</option>
                                          <option value="INR">₹/kg</option>
                                        </select>
                                        <div className="flex-1 min-w-0">
                                          <CountrySelectorPopover
                                            selectedCountries={pe.applicableCountries || []}
                                            onChange={next => updatePriceEntryInTierItem(group.id, baseItem.id, pe.id, 'applicableCountries', next)}
                                            lang={lang}
                                          />
                                        </div>
                                        {priceEntries.length > 1 && (
                                          <button
                                            type="button"
                                            onClick={() => removePriceEntryFromTierItem(group.id, baseItem.id, pe.id)}
                                            className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 p-1.5 rounded-md transition-colors shrink-0 mt-0.5 cursor-pointer"
                                            title={lang === "es" ? "Eliminar esta moneda/país" : "Remove this currency/country"}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() => addPriceEntryToTierItem(group.id, baseItem.id)}
                                      className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary hover:underline pt-0.5 px-1 cursor-pointer transition-colors"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      {lang === "es" ? "+ Agregar moneda / país al precio base" : "+ Add currency / country to base price"}
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        )}

                        {/* Surcharges & Pricing Rules */}
                        <div className="space-y-4">
                          <div className="flex items-center justify-between mb-2">
                            <Label className="text-[13px] font-bold text-foreground">
                              {lang === "es" ? "Recargos y Condiciones Adicionales" : "Additional Surcharges & Conditions"}
                            </Label>
                            <Button type="button" variant="outline" onClick={() => addGroupItem(group.id)} className="h-8 text-[12px] px-3 bg-background shadow-sm hover:bg-muted transition-colors cursor-pointer">
                              <Plus className="w-3.5 h-3.5 mr-1.5" /> {t("flanges.contracts.pricing.addRow" as never) || "Add row"}
                            </Button>
                          </div>
                        
                        {/* Table Headers */}
                        {regularItems.length > 0 && (
                          <div className="hidden md:grid grid-cols-[160px_90px_120px_1fr_220px_40px] gap-3 px-1 pb-2 border-b border-border/40 mb-3">
                            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.type")} <span className="text-danger">*</span></div>
                            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.currency")} <span className="text-danger">*</span></div>
                            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.cost")} <span className="text-danger">*</span></div>
                            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.condition")}</div>
                            <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Countries <span className="text-danger">*</span></div>
                            <div className="w-10"></div>
                          </div>
                        )}

                        {regularItems.length === 0 && (
                          <div className="text-center py-4 px-4 border border-dashed border-border/70 rounded-lg text-muted-foreground text-[12px]">
                            {lang === "es" 
                              ? "No hay recargos adicionales añadidos para este rango. Haz clic en '+ Add row' si deseas agregar recargos por aleación, grado de calidad, etc."
                              : "No additional surcharges added for this range. Click '+ Add row' to add alloy surcharges, quality grades, etc."}
                          </div>
                        )}

                        {/* Rules Rows */}
                        <div className="space-y-3">
                          {regularItems.map((item) => {
                            const currentConditions = derivedComponentType === "door_frames" ? DOOR_FRAME_CONDITIONS : FLANGE_CONDITIONS;
                          
                          const getConditionLabel = (cond: string) => {
                            switch (cond) {
                              case "Base Price": return t("flanges.contracts.new.cond.base");
                              case "Quality Grade": return t("flanges.contracts.new.cond.quality");
                              case "Weight": return t("flanges.contracts.new.cond.weight");
                              case "Raw Material Surcharge": return "Raw Material Surcharge";
                              case "Alloy Surcharge": return t("flanges.contracts.new.cond.alloy");
                              case "Machining Surcharge": return "Machining Surcharge";
                              case "Drilling": return "Drilling";
                              case "Coating / Painting": return "Coating / Painting";
                              case "Welding / Assembly": return "Welding / Assembly";
                              case "Transport / Packaging": return "Transport / Packaging";
                              case "Custom...": return t("flanges.contracts.new.cond.custom");
                              default: return cond;
                            }
                          };
                          const getPlaceholder = (cond: string) => {
                            switch (cond) {
                              case "Weight": return t("flanges.contracts.new.cond.placeholder.weight");
                              default: return t("flanges.contracts.new.cond.placeholder.other");
                            }
                          };

                          return (
                            <div key={item.id} className="grid grid-cols-[160px_90px_120px_1fr_220px_40px] gap-3 items-start bg-background py-1">
                              <div className="pt-1">
                                {currentConditions.includes(item.type) && item.type !== "Custom..." ? (
                                  <select value={item.type} onChange={e => updateGroupItem(group.id, item.id, "type", e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-[13px] font-medium focus:ring-1 focus:ring-primary/30">
                                    {currentConditions.map(cond => <option key={cond} value={cond}>{getConditionLabel(cond)}</option>)}
                                  </select>
                                ) : (
                                  <div className="relative">
                                    <Input 
                                      value={item.type === "Custom..." ? "" : item.type} 
                                      onChange={e => updateGroupItem(group.id, item.id, "type", e.target.value)} 
                                      placeholder={t("flanges.contracts.new.cond.custom")} 
                                      className="h-10 w-full pr-6 text-[13px] font-medium border-input focus:ring-1 focus:ring-primary/30" 
                                      autoFocus 
                                    />
                                    <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[12px] font-bold" onClick={() => updateGroupItem(group.id, item.id, "type", "Base Price")}>✕</button>
                                  </div>
                                )}
                              </div>
                              <div className="pt-1">
                                <select 
                                  value={item.currency || "EUR"} 
                                  onChange={e => updateGroupItem(group.id, item.id, "currency", e.target.value)} 
                                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-[13px] font-medium focus:ring-1 focus:ring-primary/30 cursor-pointer"
                                >
                                  <option value="EUR">€/kg</option>
                                  <option value="USD">$/kg</option>
                                  <option value="CNY">¥/kg</option>
                                  <option value="INR">₹/kg</option>
                                </select>
                              </div>
                              <div className="pt-1">
                                <Input type="number" step="any" value={item.basePrice} onChange={e => updateGroupItem(group.id, item.id, "basePrice", e.target.value.replace(',', '.'))} placeholder="0.00" className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" />
                              </div>
                              <div className="pt-1">
                                {item.type === "Quality Grade" ? (
                                  <>
                                    <Input
                                      list="available-grades"
                                      value={item.conditions.replace("Grade: ", "") === "Quality Grade" ? "" : item.conditions.replace("Grade: ", "")}
                                      onChange={e => updateGroupItem(group.id, item.id, "conditions", `Grade: ${e.target.value.toUpperCase()}`)}
                                      onBlur={e => {
                                        const val = e.target.value.trim().toUpperCase();
                                        if (val && !flangeTypes.includes(val)) {
                                          setSteelGrades(prev => [...prev, val]);
                                        }
                                      }}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          const val = e.currentTarget.value.trim().toUpperCase();
                                          if (val && !flangeTypes.includes(val)) {
                                            setSteelGrades(prev => [...prev, val]);
                                          }
                                        }
                                      }}
                                      placeholder={t("flanges.contracts.new.gradeExample")}
                                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-[13px] focus:ring-1 focus:ring-primary/30"
                                    />
                                    <datalist id="available-grades">
                                      {flangeTypes.map(grade => (
                                        <option key={grade} value={grade} />
                                      ))}
                                    </datalist>
                                  </>
                                ) : item.type !== "Base Price" ? (
                                  <Input 
                                    value={item.conditions === item.type ? "" : item.conditions} 
                                    onChange={e => updateGroupItem(group.id, item.id, "conditions", e.target.value)} 
                                    placeholder={getPlaceholder(item.type)}
                                    className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" 
                                  />
                                ) : (
                                  <Input 
                                    value={item.conditions === "Base Price" ? "" : item.conditions} 
                                    onChange={e => updateGroupItem(group.id, item.id, "conditions", e.target.value)} 
                                    placeholder="e.g. Max 2mm buffer included"
                                    className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" 
                                  />
                                )}
                              </div>
                              {/* Country multi-select */}
                              <div className="pt-1">
                                <CountrySelectorPopover
                                  selectedCountries={item.applicableCountries || []}
                                  onChange={next => updateGroupItem(group.id, item.id, "applicableCountries", next)}
                                  lang={lang}
                                />
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => removeGroupItem(group.id, item.id)}
                                className="h-10 w-10 p-0 shrink-0 text-muted-foreground hover:text-danger hover:bg-danger/10 border-input mt-1 cursor-pointer"
                                title={lang === "es" ? "Eliminar este recargo" : "Delete this surcharge"}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          );
                        })}
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="logistics" className="m-0 space-y-8 max-w-4xl">
              {/* Header Section */}
              <div className="space-y-1">
                <h2 className="text-2xl font-bold tracking-tight">Logistics & allocation</h2>
                <p className="text-sm text-muted-foreground">Define incoterm, volume quotas and allowed manufacturers by region</p>
              </div>

              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">
                  Incoterm & Volume Restrictions
                </h3>
                
                <div className="space-y-4 max-w-xl">
                  {/* Scope Selector: 3 options */}
                  <div className="space-y-2">
                    <Label className="text-[13px] font-bold text-foreground">{t("flanges.contracts.new.incotermScope")}</Label>
                    <div className="grid grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIncotermScope("global")}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          incotermScope === "global" 
                            ? "border-primary bg-primary/5 text-primary-dark ring-1 ring-primary/30 shadow-xs" 
                            : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-bold">{t("flanges.contracts.new.scopeGlobal")}</span>
                          {incotermScope === "global" && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{t("flanges.contracts.new.scopeGlobalDesc")}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIncotermScope("region")}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          incotermScope === "region" 
                            ? "border-primary bg-primary/5 text-primary-dark ring-1 ring-primary/30 shadow-xs" 
                            : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-bold">{t("flanges.contracts.new.scopeRegion")}</span>
                          {incotermScope === "region" && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{t("flanges.contracts.new.scopeRegionDesc")}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIncotermScope("manufacturer")}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          incotermScope === "manufacturer" 
                            ? "border-primary bg-primary/5 text-primary-dark ring-1 ring-primary/30 shadow-xs" 
                            : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-bold">{t("flanges.contracts.new.scopeManufacturer")}</span>
                          {incotermScope === "manufacturer" && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{t("flanges.contracts.new.scopeManufacturerDesc")}</p>
                      </button>
                    </div>
                  </div>

                  {/* Incoterm field when Global, or notification for regional/mfr */}
                  {incotermScope === "global" ? (
                    <div className="space-y-1.5 max-w-sm pt-1">
                      <Label className="text-[13px] font-bold text-foreground">General Incoterm <span className="text-danger">*</span></Label>
                      <select value={incoterm} onChange={e => setIncoterm(e.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-[13px] focus:ring-1 focus:ring-primary/30">
                        <option value="">{t("flanges.contracts.new.selectIncoterm")}</option>
                        {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                      </select>
                      {incoterm && (
                        <p className="text-[11px] font-medium pt-0.5">
                          {incotermIncludesFreight(incoterm) ? (
                            <span className="text-emerald-700 font-semibold">✓ {t("flanges.contracts.logistics.incotermIncludesFreight").replace("{incoterm}", incoterm)}</span>
                          ) : (
                            <span className="text-amber-700 font-semibold">⚠ {t("flanges.contracts.logistics.incotermExcludesFreight").replace("{incoterm}", incoterm)}</span>
                          )}
                        </p>
                      )}
                    </div>
                  ) : incotermScope === "region" ? (
                    <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-[11.5px] text-slate-600 flex items-center gap-2">
                      <span className="text-base">ℹ️</span>
                      <span>{t("flanges.contracts.new.scopeRegionDesc")}. Aparecerá un selector en la cabecera de cada región.</span>
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-[11.5px] text-slate-600 flex items-center gap-2">
                      <span className="text-base">ℹ️</span>
                      <span>{t("flanges.contracts.new.scopeManufacturerDesc")}. Aparecerá un selector junto a cada fabricante en la lista.</span>
                    </div>
                  )}

                  <div className="flex items-center space-x-2 pt-2 border-t border-border/40">
                    <Checkbox id="hasQuotas" checked={hasQuotas} onCheckedChange={(checked) => setHasQuotas(checked as boolean)} />
                    <label htmlFor="hasQuotas" className="text-[13px] font-bold leading-none cursor-pointer">
                      {t("flanges.contracts.new.enableQuotas")}
                    </label>
                  </div>
                </div>
              </div>
              
              {hasQuotas && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-border/60 pb-3">
                    <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                      {t("flanges.contracts.new.quotasTitle")}
                    </h3>
                    <Button type="button" variant="outline" onClick={addQuota} className="h-8 text-[12px] px-3 bg-background shadow-sm hover:bg-muted transition-colors">
                      <Plus className="w-3.5 h-3.5 mr-1.5" /> {t("flanges.contracts.new.addMonth")}
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {/* Headers */}
                    <div className="hidden md:grid grid-cols-[160px_140px_1fr_40px] gap-3 px-1 pb-2 border-b border-border/40">
                      <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.monthCol")}</div>
                      <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.scopeCol")}</div>
                      <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.maxTonnageCol")}</div>
                      <div className="w-10"></div>
                    </div>

                    {monthlyQuotas.map((quota, idx) => (
                      <div key={idx} className="grid grid-cols-[160px_140px_1fr_40px] gap-3 items-center bg-background py-1">
                        <Input type="month" value={quota.month} onChange={e => updateQuota(idx, "month", e.target.value)} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" />
                        <select
                          value={quota.regionScope || "Global"}
                          onChange={e => updateQuota(idx, "regionScope", e.target.value)}
                          className="h-10 rounded-md border border-input bg-background px-2 text-[13px] focus:ring-1 focus:ring-primary/30"
                        >
                          <option value="Global">Global</option>
                          {Object.keys(draftRegionalMatrix).map(r => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                        <Input type="number" min="0" value={quota.maxTonnage} onChange={e => updateQuota(idx, "maxTonnage", e.target.value)} placeholder="0" className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" />
                        <Button variant="outline" onClick={() => removeQuota(idx)} className="h-10 w-10 p-0 shrink-0 text-muted-foreground hover:text-danger hover:bg-danger/10 border-input"><Trash2 className="w-4 h-4" /></Button>
                      </div>
                    ))}
                    {monthlyQuotas.length === 0 && (
                      <p className="text-[13px] text-muted-foreground italic mt-2">{t("flanges.contracts.new.logistics.quotasEmpty")}</p>
                    )}
                  </div>
                  
                  <p className="text-[11px] text-muted-foreground">{t("flanges.contracts.new.quotasDesc")}</p>
                </div>
              )}

              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                  <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                    {t("flanges.contracts.new.allowedMfrsTitle")}
                  </h3>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="h-8 text-[12px] px-3 bg-background shadow-sm hover:bg-muted transition-colors">
                        <Plus className="w-3.5 h-3.5 mr-1.5" /> {t("flanges.contracts.new.addRegion")}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-[200px]">
                      {Object.keys(REGIONS).map(r => (
                        <DropdownMenuItem key={r} onClick={() => addRegion(r)} className="cursor-pointer text-[13px]">
                          {r}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="space-y-5">
                  {Object.entries(draftRegionalMatrix).map(([r, pricing]) => (
                    <div key={r} className="p-4 bg-white rounded-xl border border-primary/20 shadow-sm">
                      <div className="flex justify-between items-center mb-4">
                        <div className="flex items-center gap-2">
                          <Globe2 className="h-4 w-4 text-primary" />
                          <span className="text-[14px] font-bold text-primary-dark">{pricing.regionName}</span>
                          {incotermScope === "region" && (
                            <div className="flex items-center gap-1.5 ml-2 bg-slate-50 border border-slate-200/90 rounded-md px-2 py-0.5 shadow-2xs">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t("flanges.contracts.logistics.regionalIncoterm")}:</span>
                              <select 
                                value={pricing.incoterm || incoterm || "FCA"}
                                onChange={e => {
                                  const val = e.target.value;
                                  setDraftRegionalMatrix(prev => ({
                                    ...prev,
                                    [r]: { ...prev[r], incoterm: val }
                                  }));
                                }}
                                className="text-[11.5px] font-bold text-primary-dark bg-transparent border-0 p-0 focus:ring-0 cursor-pointer"
                              >
                                {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                              </select>
                            </div>
                          )}
                        </div>
                        <button onClick={() => removeRegion(r)} className="text-[11px] text-danger hover:underline font-medium">{t("common.delete") || "Remove"}</button>
                      </div>

                      {/* Tower Manufacturers & Transit Routes */}
                      <div className="mt-2 pt-3 border-t border-border/60">
                        {(() => {
                          const allFactoriesInRegion = (manufacturersDb || []).filter((m: any) => isManufacturerInRegion(m, pricing.regionName));
                          const selected = pricing.selectedMfrs !== undefined 
                            ? pricing.selectedMfrs 
                            : (pricing.excludedMfrs ? allFactoriesInRegion.filter((m: any) => !pricing.excludedMfrs?.includes(m.name)).map((m: any) => m.name) : []);
                          const visibleFactories = allFactoriesInRegion.filter((m: any) => selected.includes(m.name));
                          const availableToAdd = allFactoriesInRegion.filter((m: any) => !selected.includes(m.name));

                          return (
                            <>
                              <div className="flex items-center justify-between mb-3">
                                <h4 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 text-primary" /> {t("flanges.contracts.logistics.mfrsTitle")} ({visibleFactories.length})
                                </h4>
                                <div className="flex items-center gap-1.5">
                                  {availableToAdd.length > 0 ? (
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="sm" className="h-7 text-[11.5px] px-2.5 text-primary border-primary/30 hover:bg-primary/5 font-medium shadow-xs">
                                          <Plus className="h-3.5 w-3.5 mr-1" /> {t("flanges.contracts.logistics.addMfr")} ({availableToAdd.length})
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="w-[280px] max-h-[280px] overflow-y-auto">
                                        <DropdownMenuItem 
                                          onClick={() => {
                                            setDraftRegionalMatrix(prev => ({
                                              ...prev,
                                              [r]: {
                                                ...prev[r],
                                                selectedMfrs: [...selected, ...availableToAdd.map((m: any) => m.name)]
                                              }
                                            }));
                                          }}
                                          className="cursor-pointer text-[12px] font-semibold text-blue-600 flex justify-between items-center py-2 bg-blue-50/50 hover:bg-blue-100"
                                        >
                                          <span>
                                            {t("flanges.contracts.logistics.selectAllMfrs")}
                                          </span>
                                          <span className="text-[10px] bg-blue-200/60 text-blue-800 font-bold px-1.5 py-0.5 rounded">
                                            +{availableToAdd.length}
                                          </span>
                                        </DropdownMenuItem>
                                        {selected.length > 0 && (
                                          <DropdownMenuItem 
                                            onClick={() => {
                                              setDraftRegionalMatrix(prev => ({
                                                ...prev,
                                                [r]: {
                                                  ...prev[r],
                                                  selectedMfrs: []
                                                }
                                              }));
                                            }}
                                            className="cursor-pointer text-[12px] font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 flex items-center gap-1.5 py-1.5"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                            {t("flanges.contracts.logistics.deselectAllMfrs")}
                                          </DropdownMenuItem>
                                        )}
                                        <div className="border-b border-border/50 my-1" />
                                        {availableToAdd.map((m: any) => {
                                          const countryName = (COUNTRY_NAMES as Record<string, string>)[m.country?.toUpperCase()] || m.country;
                                          return (
                                            <DropdownMenuItem 
                                              key={m.name}
                                              onClick={() => {
                                                setDraftRegionalMatrix(prev => ({
                                                  ...prev,
                                                  [r]: {
                                                    ...prev[r],
                                                    selectedMfrs: [...selected, m.name]
                                                  }
                                                }));
                                              }}
                                              className="cursor-pointer text-[12px] flex justify-between items-center py-1.5"
                                            >
                                              <span className="font-medium truncate">{m.name}</span>
                                              <span className="text-[10px] text-muted-foreground ml-2 shrink-0 bg-slate-100 px-1.5 py-0.5 rounded">{countryName}</span>
                                            </DropdownMenuItem>
                                          );
                                        })}
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  ) : visibleFactories.length > 0 ? (
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="sm" className="h-7 text-[11px] px-2 text-slate-600 border-slate-200 hover:bg-slate-50 font-medium">
                                          <span>{visibleFactories.length} Torreros</span>
                                          <ChevronDown className="h-3 w-3 ml-1 text-slate-400" />
                                        </Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end" className="w-[180px]">
                                        <DropdownMenuItem 
                                          onClick={() => {
                                            setDraftRegionalMatrix(prev => ({
                                              ...prev,
                                              [r]: {
                                                ...prev[r],
                                                selectedMfrs: []
                                              }
                                            }));
                                          }}
                                          className="cursor-pointer text-[12px] font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 flex items-center gap-1.5 py-1.5"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                          {t("flanges.contracts.logistics.deselectAllMfrs")}
                                        </DropdownMenuItem>
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  ) : null}
                                </div>
                              </div>

                              {visibleFactories.length === 0 ? (
                                <div className="p-6 bg-slate-50/60 rounded-xl border border-dashed border-slate-200 text-center">
                                  <Building2 className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                                  <p className="text-[12px] font-medium text-slate-700">
                                    {t("flanges.contracts.logistics.emptyMfrsTitle")} {pricing.regionName}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground mt-0.5">
                                    {t("flanges.contracts.logistics.emptyMfrsDesc")}
                                  </p>
                                  {availableToAdd.length > 0 && (
                                    <div className="mt-3 flex justify-center gap-2">
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                          setDraftRegionalMatrix(prev => ({
                                            ...prev,
                                            [r]: {
                                              ...prev[r],
                                              selectedMfrs: availableToAdd.map((m: any) => m.name)
                                            }
                                          }));
                                        }}
                                        className="h-7 text-[11.5px] font-medium text-primary border-primary/30 hover:bg-primary/10"
                                      >
                                        {t("flanges.contracts.logistics.selectAllMfrs")} ({availableToAdd.length})
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-3">
                                  {visibleFactories.map((m: any) => {
                                    const mfrKey = m.name;
                                    const routes = pricing.mfrRoutes?.[mfrKey] || [];
                                    const countryCode = m.country?.toUpperCase();
                                    const countryName = (COUNTRY_NAMES as Record<string, string>)[countryCode] || m.country;

                                    return (
                                      <div key={m.name} className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 hover:border-primary/30 transition-all">
                                        <div className="flex items-center justify-between mb-2.5">
                                          <div className="flex items-center gap-2">
                                            <span className="font-bold text-[13px] text-primary-dark">{m.name}</span>
                                            <Badge variant="secondary" className="text-[10px] py-0 px-1.5 bg-white border border-slate-200 text-slate-700 font-medium">
                                              {countryName}
                                            </Badge>
                                            {incotermScope === "manufacturer" && (
                                              <div className="flex items-center gap-1.5 bg-white border border-slate-200/90 rounded-md px-2 py-0.5 shadow-2xs">
                                                <span className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">{t("flanges.contracts.logistics.mfrIncoterm")}:</span>
                                                <select 
                                                  value={pricing.mfrIncoterms?.[mfrKey] || pricing.incoterm || incoterm || "FCA"}
                                                  onChange={e => {
                                                    const val = e.target.value;
                                                    setDraftRegionalMatrix(prev => ({
                                                      ...prev,
                                                      [r]: {
                                                        ...prev[r],
                                                        mfrIncoterms: {
                                                          ...(prev[r].mfrIncoterms || {}),
                                                          [mfrKey]: val
                                                        }
                                                      }
                                                    }));
                                                  }}
                                                  className="text-[11px] font-bold text-primary-dark bg-transparent border-0 p-0 focus:ring-0 cursor-pointer"
                                                >
                                                  {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                                                </select>
                                              </div>
                                            )}
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <button 
                                              onClick={() => {
                                                const currentRoutes = pricing.mfrRoutes?.[mfrKey] || [];
                                                const updated = [...currentRoutes, { id: Math.random().toString(36).substr(2, 9), name: "", weeks: "", mode: "Sea", cost: "" }];
                                                setDraftRegionalMatrix(prev => ({
                                                  ...prev,
                                                  [r]: {
                                                    ...prev[r],
                                                    mfrRoutes: {
                                                      ...(prev[r].mfrRoutes || {}),
                                                      [mfrKey]: updated
                                                    }
                                                  }
                                                }));
                                              }}
                                              className="text-[11px] font-semibold text-primary hover:text-primary-dark flex items-center gap-1 hover:underline mr-1"
                                            >
                                              <Plus className="h-3 w-3" /> {t("flanges.contracts.logistics.add")}
                                            </button>
                                            <button
                                              onClick={() => {
                                                setDraftRegionalMatrix(prev => ({
                                                  ...prev,
                                                  [r]: {
                                                    ...prev[r],
                                                    selectedMfrs: selected.filter((name: string) => name !== m.name)
                                                  }
                                                }));
                                              }}
                                              className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-md transition-colors"
                                              title={t("flanges.contracts.logistics.removeMfrTitle")}
                                            >
                                              <X className="h-4 w-4" />
                                            </button>
                                          </div>
                                        </div>

                                        {routes.length === 0 ? (
                                          <p className="text-[11px] text-muted-foreground italic pl-1 py-0.5">
                                            {t("flanges.contracts.logistics.emptyRoutes")}
                                          </p>
                                        ) : (
                                          <div className="flex flex-col gap-2">
                                            {routes.map((rt: any, idx: number) => {
                                              const transitWeeks = Number(rt.weeks) || 0;
                                              const fabWeeks = Number(productionTime) || 0;
                                              const totalLeadTime = fabWeeks + transitWeeks;

                                              return (
                                                <div key={rt.id} className="flex items-center gap-2 bg-white rounded-lg border border-slate-200 shadow-sm px-2 py-1.5 hover:border-primary/40 transition-colors">
                                                  {/* Mode */}
                                                  <select 
                                                    value={rt.mode || "Sea"} 
                                                    onChange={e => {
                                                      const currentRoutes = [...(pricing.mfrRoutes?.[mfrKey] || [])];
                                                      currentRoutes[idx].mode = e.target.value;
                                                      setDraftRegionalMatrix(prev => ({
                                                        ...prev,
                                                        [r]: { ...prev[r], mfrRoutes: { ...(prev[r].mfrRoutes || {}), [mfrKey]: currentRoutes } }
                                                      }));
                                                    }}
                                                    className="h-7 w-[64px] shrink-0 text-[11.5px] bg-transparent border-0 outline-none cursor-pointer px-1 text-slate-700 font-semibold"
                                                  >
                                                    <option value="Sea">Sea</option>
                                                    <option value="Road">Road</option>
                                                    <option value="Train">Train</option>
                                                    <option value="Air">Air</option>
                                                  </select>

                                                  <div className="h-4 w-px bg-slate-200 shrink-0" />

                                                  {/* Route Name: Flex-1 to naturally fill space */}
                                                  <Input 
                                                    placeholder={t("flanges.contracts.logistics.routeNamePlaceholder")}
                                                    value={rt.name}
                                                    onChange={e => {
                                                      const currentRoutes = [...(pricing.mfrRoutes?.[mfrKey] || [])];
                                                      currentRoutes[idx].name = e.target.value;
                                                      setDraftRegionalMatrix(prev => ({
                                                        ...prev,
                                                        [r]: { ...prev[r], mfrRoutes: { ...(prev[r].mfrRoutes || {}), [mfrKey]: currentRoutes } }
                                                      }));
                                                    }}
                                                    className="flex-1 min-w-[140px] h-7 text-[12px] px-2 border-0 shadow-none focus-visible:ring-0 placeholder:text-muted-foreground/45"
                                                  />

                                                  <div className="h-4 w-px bg-slate-200 shrink-0" />

                                                  {/* Transit Time: Clean segmented box */}
                                                  <div className="flex items-center rounded-md border border-slate-200 bg-slate-50/70 h-7 px-1.5 shrink-0" title={t("flanges.contracts.logistics.transitTimeTitle")}>
                                                    <Input 
                                                      type="number"
                                                      min="0"
                                                      placeholder="0"
                                                      value={rt.weeks ?? ""}
                                                      onChange={e => {
                                                        const currentRoutes = [...(pricing.mfrRoutes?.[mfrKey] || [])];
                                                        currentRoutes[idx].weeks = e.target.value;
                                                        setDraftRegionalMatrix(prev => ({
                                                          ...prev,
                                                          [r]: { ...prev[r], mfrRoutes: { ...(prev[r].mfrRoutes || {}), [mfrKey]: currentRoutes } }
                                                        }));
                                                      }}
                                                      className="h-full w-8 text-[11.5px] font-semibold text-center bg-transparent border-0 p-0 shadow-none focus-visible:ring-0"
                                                    />
                                                    <span className="text-[10px] text-muted-foreground font-medium pl-0.5">{t("flanges.contracts.logistics.weeksUnit")}</span>
                                                  </div>

                                                  {/* Freight Cost or Included Badge */}
                                                  {(() => {
                                                    const effIncoterm = (
                                                      incotermScope === "manufacturer"
                                                        ? (pricing.mfrIncoterms?.[mfrKey] || pricing.incoterm || incoterm || "FCA")
                                                        : incotermScope === "region"
                                                          ? (pricing.incoterm || incoterm || "FCA")
                                                          : (incoterm || "FCA")
                                                    );
                                                    const hasFreight = incotermIncludesFreight(effIncoterm);

                                                    if (!hasFreight) {
                                                      return (
                                                        <div className="flex items-center rounded-md border border-slate-200 bg-slate-50/70 h-7 px-1.5 shrink-0" title={t("flanges.contracts.logistics.freightCostTitle")}>
                                                          <Input 
                                                            type="number"
                                                            min="0"
                                                            step="0.01"
                                                            placeholder="0.00"
                                                            value={rt.cost ?? ""}
                                                            onChange={e => {
                                                              const currentRoutes = [...(pricing.mfrRoutes?.[mfrKey] || [])];
                                                              currentRoutes[idx].cost = e.target.value;
                                                              setDraftRegionalMatrix(prev => ({
                                                                ...prev,
                                                                [r]: { ...prev[r], mfrRoutes: { ...(prev[r].mfrRoutes || {}), [mfrKey]: currentRoutes } }
                                                              }));
                                                            }}
                                                            className="h-full w-12 text-[11.5px] font-semibold text-right bg-transparent border-0 p-0 shadow-none focus-visible:ring-0"
                                                          />
                                                          <select
                                                            value={rt.currency || "EUR"}
                                                            onChange={e => {
                                                              const currentRoutes = [...(pricing.mfrRoutes?.[mfrKey] || [])];
                                                              currentRoutes[idx].currency = e.target.value;
                                                              setDraftRegionalMatrix(prev => ({
                                                                ...prev,
                                                                [r]: { ...prev[r], mfrRoutes: { ...(prev[r].mfrRoutes || {}), [mfrKey]: currentRoutes } }
                                                              }));
                                                            }}
                                                            className="h-full bg-transparent border-0 text-[10.5px] font-semibold text-slate-600 pl-1 pr-0.5 cursor-pointer outline-none hover:text-primary transition-colors"
                                                            title={t("flanges.contracts.logistics.freightCurrencyTitle")}
                                                          >
                                                            <option value="EUR">€/kg</option>
                                                            <option value="USD">$/kg</option>
                                                            <option value="CNY">¥/kg</option>
                                                            <option value="INR">₹/kg</option>
                                                          </select>
                                                        </div>
                                                      );
                                                    } else {
                                                      return (
                                                        <span className="h-6 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2 rounded-md shrink-0 flex items-center gap-1" title={`${t("flanges.contracts.logistics.freightIncTooltip")} ${effIncoterm}`}>
                                                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                                                          {t("flanges.contracts.logistics.freightInc")} ({effIncoterm})
                                                        </span>
                                                      );
                                                    }
                                                  })()}

                                                  {/* Total Lead Time */}
                                                  {fabWeeks > 0 && transitWeeks > 0 && (
                                                    <span className="h-6 text-[10.5px] font-semibold text-blue-700 bg-blue-50/90 px-2 rounded-md border border-blue-200/80 shrink-0 flex items-center whitespace-nowrap" title={`${t("flanges.contracts.logistics.fabTimeShort")} (${fabWeeks}w) + ${t("flanges.contracts.logistics.transTimeShort")} (${transitWeeks}w)`}>
                                                      {t("flanges.contracts.logistics.totalLT")}: {totalLeadTime} {t("flanges.contracts.logistics.weeksUnit")}
                                                    </span>
                                                  )}

                                                  {/* Delete button */}
                                                  <button 
                                                    onClick={() => {
                                                      const currentRoutes = [...(pricing.mfrRoutes?.[mfrKey] || [])];
                                                      currentRoutes.splice(idx, 1);
                                                      setDraftRegionalMatrix(prev => ({
                                                        ...prev,
                                                        [r]: { ...prev[r], mfrRoutes: { ...(prev[r].mfrRoutes || {}), [mfrKey]: currentRoutes } }
                                                      }));
                                                    }}
                                                    className="text-muted-foreground hover:text-red-600 hover:bg-red-50 p-1 rounded transition-colors shrink-0"
                                                    title={t("flanges.contracts.logistics.removeRouteTitle")}
                                                  >
                                                    <X className="h-3.5 w-3.5" />
                                                  </button>
                                                </div>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                      </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="technical" className="m-0 space-y-8">
              <div className="grid gap-2">
                <Label className="text-[14px] font-bold text-foreground mb-2 block">{t("flanges.contracts.new.flangeTypes")} <span className="text-danger">*</span></Label>
                <div className="flex flex-wrap gap-2 items-center bg-background p-4 rounded-xl border border-border shadow-sm min-h-[60px]">
                  {flangeTypes.map(g => (
                    <Badge
                      key={g}
                      variant="secondary"
                      className="font-bold text-[13px] flex items-center gap-1.5 pl-3.5 pr-2 py-1.5 bg-primary/10 text-primary hover:bg-primary/20"
                    >
                      {g}
                      <button onClick={() => toggleSteelGrade(g)} className="h-5 w-5 rounded-full hover:bg-primary/20 flex items-center justify-center transition-colors">
                        <span className="sr-only">{t("common.delete")}</span>
                        ×
                      </button>
                    </Badge>
                  ))}
                  <Input 
                    value={newGradeInput}
                    onChange={e => setNewGradeInput(e.target.value)}
                    onKeyDown={handleAddGrade}
                    placeholder={flangeTypes.length === 0 ? t("flanges.contracts.new.addGrade") : t("flanges.contracts.new.addGradeMore")}
                    className="h-9 w-[180px] text-[13px] px-2 py-0 border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                  />
                </div>
              </div>

              <div className="pt-2">
                <Label className="text-[14px] font-bold text-foreground mb-3 block">{t("flanges.contracts.new.notes")}</Label>
                <textarea maxLength={1000} value={additionalConditions} onChange={e => setAdditionalConditions(e.target.value)} placeholder={t("flanges.contracts.new.notesPlaceholder")} className="w-full h-28 p-4 rounded-xl border border-border bg-background resize-none text-[13px] shadow-sm leading-relaxed" />
                <div className="text-right mt-1.5">
                  <span className="text-[12px] text-muted-foreground font-medium">{additionalConditions.length} / 1000</span>
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="p-4 px-6 border-t border-border shrink-0 bg-muted/10 flex items-center justify-between">
          <Button variant="ghost" onClick={() => {
            if (activeStep > 0) {
              setActiveStep(activeStep - 1);
            } else {
              setOpen(false);
            }
          }} disabled={isSaving} className="h-10 px-6 text-[13px] font-medium text-muted-foreground hover:text-foreground">
            {activeStep > 0 ? t("flanges.contracts.wizard.back") : t("common.cancel")}
          </Button>
          
          {activeStep < steps.length - 1 ? (
            <Button 
              type="button"
              onClick={handleNextStep} 
              disabled={activeStep === 1 && diameterGroups.length === 0}
              className="h-10 px-8 text-[13px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {t("flanges.contracts.wizard.nextStep")}
            </Button>
          ) : (
            <Button onClick={handleSave} className="h-10 px-8 text-[13px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm gap-2" disabled={isSaving}>
              <Check className="w-4 h-4" /> {isSaving ? t("common.saving") : t("flanges.contracts.new.save")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Multi-Select Filter Component
// ============================================================
function MultiSelectFilter({ 
  title, 
  options, 
  selected, 
  onChange 
}: { 
  title: string; 
  options: { label: string; value: string }[]; 
  selected: string[]; 
  onChange: (val: string[]) => void;
}) {
  const toggle = (val: string) => {
    if (selected.includes(val)) {
      onChange(selected.filter(v => v !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="h-10 flex items-center justify-between min-w-[160px] gap-2 rounded-xl border border-input bg-background shadow-sm hover:bg-muted/50 px-4 text-[13px] font-medium text-foreground focus:ring-1 focus:ring-primary/30 outline-none cursor-pointer transition-colors">
          <span className="truncate">
            {selected.length === 0 ? title : `${title} (${selected.length})`}
          </span>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[200px] p-2" align="start">
        <div className="flex flex-col gap-1 max-h-[300px] overflow-y-auto">
          {options.map(opt => (
            <label key={opt.value} className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted/50 rounded-md cursor-pointer">
              <Checkbox 
                checked={selected.includes(opt.value)} 
                onCheckedChange={() => toggle(opt.value)} 
              />
              <span className="text-[13px]">{opt.label}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ============================================================
// Contracts List // ============================================================
// MAIN ROUTE COMPONENT
// ============================================================
function ContractsList() {
  const { t } = useI18n();
  const { projects: loadedProjects, contracts: loadedContracts, manufacturersList, suppliersList } = Route.useLoaderData();
  const projects = loadedProjects as unknown as Project[];
  
  // Enrich dynamic manufacturers with region
  const manufacturers = useMemo(() => {
    return (manufacturersList as {id: string, name: string, country: string}[]).map(m => {
      let region = "Other";
      
      // Find the country code from the full name
      let countryCode = "";
      for (const [code, fullName] of Object.entries(COUNTRY_NAMES)) {
        if (fullName.toLowerCase() === m.country.toLowerCase()) {
          countryCode = code;
          break;
        }
      }

      // If we didn't find a code, fallback to checking if it's already a code
      const codeToSearch = countryCode || m.country;

      for (const [reg, countries] of Object.entries(REGIONS)) {
        if (countries.includes(codeToSearch.toUpperCase())) {
          region = reg;
          break;
        }
      }
      return { ...m, region };
    });
  }, [manufacturersList]);

  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [contracts, setContracts] = useState<Contract[]>(loadedContracts as unknown as Contract[]);
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [filterYears, setFilterYears] = useState<string[]>([]);
  const [filterRegions, setFilterRegions] = useState<string[]>([]);
  const [showDeleted, setShowDeleted] = useState(false);

  const years = useMemo(() => [...new Set(contracts.map(c => c.year))].sort((a, b) => b - a), [contracts]);

  const updateStatus = async (id: string, newStatus: Contract["status"]) => {
    try {
      const original = contracts.find(c => c.id === id);
      if (original) {
        await updateContractBaseInfo({ data: { ...original, status: newStatus } });
      }
      setContracts(contracts.map(c => c.id === id ? { ...c, status: newStatus } : c));
      toast.success(newStatus === "Eliminado" ? t("flanges.contracts.list.toast.deleted") : t("flanges.contracts.toast.statusUpdated"));
    } catch (e) {
      toast.error(t("flanges.contracts.toast.statusError"));
    }
  };

  const cloneContract = async (id: string) => {
    const original = contracts.find(c => c.id === id);
    if (!original) return;
    
    const year = new Date().getFullYear() + 1;
    const cleanSupplier = original.supplierName.replace(/\s+/g, "");
    
    // Find next sequence number for the cloned year
    const supplierYearContracts = contracts.filter(c => c.contractName && c.contractName.startsWith(`${cleanSupplier}-${year}-`));
    const sequenceNum = (supplierYearContracts.length + 1).toString().padStart(2, '0');
    
    const cloned = {
      ...original,
      id: crypto.randomUUID(),
      contractName: `${cleanSupplier}-${year}-${sequenceNum}`,
      year,
      status: "draft" as "draft"
    };

    try {
      const toastId = toast.loading(t("flanges.contracts.toast.cloning"));
      const res = await createFlangesContract({ data: cloned });
      cloned.id = res.id;
      setContracts([cloned, ...contracts]);
      toast.success(t("flanges.contracts.toast.cloneSuccess"), { id: toastId });
    } catch (err: any) {
      toast.error(err.message || t("flanges.contracts.toast.cloneError"));
    }
  };

  const filtered = useMemo(() => {
    const result = contracts.filter(c => {
      if (!showDeleted && c.status === "Eliminado") return false;
      const search = q.trim().toLowerCase();
      const effStatus = getEffectiveStatus(c);
      if (search && !c.supplierName.toLowerCase().includes(search) && !c.id.toLowerCase().includes(search) && !c.supplierCountry.toLowerCase().includes(search)) return false;
      if (filterStatuses.length > 0 && !filterStatuses.includes(effStatus)) {
        if (!(showDeleted && effStatus === "Eliminado")) return false;
      }
      if (filterYears.length > 0 && !filterYears.includes(c.year.toString())) return false;
      if (filterRegions.length > 0 && !c.allowedManufacturers.some(m => {
        const tm = manufacturers.find(x => x.id === m.manufacturerId);
        return tm && filterRegions.includes(tm.region);
      })) return false;
      return true;
    });

    return result.sort((a: any, b: any) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (dateA !== dateB) return dateB - dateA;

      if (a.year !== b.year) return b.year - a.year;
      const nameA = a.contractName || a.id;
      const nameB = b.contractName || b.id;
      return nameB.localeCompare(nameA);
    });
  }, [q, contracts, filterStatuses, filterYears, filterRegions, showDeleted, manufacturers]);

  const hasFilters = filterStatuses.length > 0 || filterYears.length > 0 || filterRegions.length > 0;

  const activeCount = contracts.filter(c => c.status === "active").length;
  const totalVolumeTons = contracts.filter(c => c.status === "active" && c.componentType !== "door_frames").reduce((acc, c) => acc + c.targetVolumeKg, 0);
  const totalConsumedTons = contracts.filter(c => c.status === "active" && c.componentType !== "door_frames").reduce((acc, c) => acc + c.consumedVolumeKg + ((c as any).allocatedVolumeT || 0), 0);
  const totalVolumeSets = contracts.filter(c => c.status === "active" && (c.targetVolumeSets || 0) > 0).reduce((acc, c) => acc + (c.targetVolumeSets || 0), 0);
  const totalConsumedSets = contracts.filter(c => c.status === "active" && (c.targetVolumeSets || 0) > 0).reduce((acc, c) => acc + (c.consumedVolumeSets || 0), 0);

  const statusColor: Record<string, string> = {
    active: "bg-success/10 text-success border-success/30",
    expired: "bg-muted text-muted-foreground",
    negotiating: "bg-warning/10 text-warning border-warning/30",
    Eliminado: "bg-danger/10 text-danger border-danger/30",
    draft: "bg-info/10 text-info border-info/30",
    consumed: "bg-destructive/10 text-destructive border-destructive/30",
    inactive: "bg-secondary/20 text-secondary-foreground border-secondary/30",
  };

  return (
    <PageShell
      title={t("flanges.contracts.title")}
      subtitle={t("flanges.contracts.subtitle")}
      actions={<NewContractDialog onAdd={(c) => { setContracts([c, ...contracts]); }} contracts={contracts} manufacturersDb={manufacturers} suppliersDb={suppliersList} />}
    >
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">

        {/* Card 1: Active Contracts */}
        <Card className="relative p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)] overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl bg-primary/70" />
          <div className="absolute top-4 right-4 h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center">
            <svg className="w-4.5 h-4.5 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
          </div>
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest pr-10">{t("flanges.contracts.kpi.active")}</p>
          <p className="mt-3 text-4xl font-bold text-foreground tracking-tight">{activeCount}</p>
          <p className="mt-1.5 text-[12px] text-muted-foreground font-medium">{t("flanges.contracts.kpi.contractsActive")}</p>
        </Card>

        {/* Card 2: Flanges Available */}
        <Card className="relative p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-success/5 to-white transition-all hover:shadow-[var(--shadow-md)] overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl bg-success" />
          <div className="absolute top-4 right-4 h-9 w-9 rounded-xl bg-success/15 flex items-center justify-center">
            <svg className="w-4.5 h-4.5 text-success" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          </div>
          <p className="text-[11px] font-bold text-success uppercase tracking-widest pr-10">{t("flanges.contracts.kpi.flangesAvailable")}</p>
          <p className="mt-3 text-4xl font-bold text-success tracking-tight">
            {new Intl.NumberFormat("en-US").format(totalVolumeTons - totalConsumedTons)}<span className="text-[15px] font-medium text-success/60 ml-1.5">t</span>
          </p>
          <p className="mt-1.5 text-[12px] text-success/70 font-medium">
            {t("flanges.contracts.kpi.ofTotal")} {new Intl.NumberFormat("en-US").format(totalVolumeTons)} t {t("flanges.contracts.kpi.totalLabel")}
          </p>
        </Card>

        {/* Card 3: Flanges Volume */}
        <Card className="relative p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)] overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl bg-chart-4/70" />
          <div className="absolute top-4 right-4 h-9 w-9 rounded-xl bg-chart-4/10 flex items-center justify-center">
            <svg className="w-4.5 h-4.5 text-chart-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
          </div>
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest pr-10">{t("flanges.contracts.kpi.flangesVolume")}</p>
          <p className="mt-3 text-4xl font-bold text-foreground tracking-tight">
            {new Intl.NumberFormat("en-US").format(totalVolumeTons)}<span className="text-[15px] font-medium text-muted-foreground ml-1.5">t</span>
          </p>
          <p className="mt-1.5 text-[12px] text-muted-foreground font-medium">
            {new Intl.NumberFormat("en-US").format(totalConsumedTons)} t {t("flanges.contracts.kpi.consumedLabel")}
          </p>
        </Card>

        {/* Card 4: Door Frames */}
        <Card className="relative p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)] overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl bg-chart-2/70" />
          <div className="absolute top-4 right-4 h-9 w-9 rounded-xl bg-chart-2/10 flex items-center justify-center">
            <svg className="w-4.5 h-4.5 text-chart-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          </div>
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest pr-10">{t("flanges.contracts.kpi.doorFrames")}</p>
          <div className="mt-3 flex flex-col gap-1.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-bold text-foreground tracking-tight">{new Intl.NumberFormat("en-US").format(totalVolumeSets)}</span>
              <span className="text-[12px] font-medium text-muted-foreground">{t("flanges.contracts.kpi.setsTotal")}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-success">{new Intl.NumberFormat("en-US").format(totalVolumeSets - totalConsumedSets)}</span>
              <span className="text-[11px] font-medium text-success/70">{t("flanges.contracts.kpi.setsAvailable")}</span>
            </div>
          </div>
        </Card>

      </div>

      <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
        {/* Toolbar */}
        <div className="px-6 py-5 border-b border-muted/50 flex flex-wrap items-center gap-3 bg-muted/10">
          <label className="flex items-center gap-2 h-10 mr-2 bg-background hover:bg-muted/50 px-4 rounded-xl border border-input shadow-sm text-[13px] text-foreground font-medium select-none cursor-pointer transition-colors">
            <Checkbox 
              checked={showDeleted} 
              onCheckedChange={(c) => setShowDeleted(c === true)} 
            />
            {t("flanges.contracts.list.filters.showDeleted")}
          </label>
          <div className="relative w-[280px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("flanges.contracts.list.filters.search")} className="pl-9 h-10 text-[13.5px] bg-background border border-input shadow-sm focus-visible:ring-1 focus-visible:ring-primary/30 rounded-xl transition-colors" />
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {hasFilters ? (
              <button 
                onClick={() => {
                  setFilterStatuses([]);
                  setFilterYears([]);
                  setFilterRegions([]);
                }}
                className="h-9 flex items-center justify-center rounded-xl border-0 bg-destructive/10 px-3 text-[13px] font-medium text-destructive hover:bg-destructive/20 focus:ring-1 focus:ring-destructive/30 outline-none cursor-pointer transition-colors mr-1"
                title={t("flanges.contracts.filter.clear")}
              >
                <FilterX className="h-4 w-4" />
              </button>
            ) : (
              <Filter className="h-4 w-4 text-muted-foreground mr-1" />
            )}
            <MultiSelectFilter 
              title={t("flanges.contracts.filter.status")}
              options={[
                { label: t("flanges.contracts.status.active"), value: "active" },
                { label: t("flanges.contracts.status.negotiating"), value: "negotiating" },
                { label: t("flanges.contracts.status.draft"), value: "draft" },
                { label: t("flanges.contracts.status.expired"), value: "expired" },
                { label: t("flanges.contracts.status.consumed"), value: "consumed" },
                { label: t("flanges.contracts.status.inactive"), value: "inactive" },
              ]}
              selected={filterStatuses}
              onChange={setFilterStatuses}
            />
            <MultiSelectFilter 
              title={t("flanges.contracts.filter.year")}
              options={years.map(y => ({ label: y.toString(), value: y.toString() }))}
              selected={filterYears}
              onChange={setFilterYears}
            />
            <MultiSelectFilter 
              title={t("flanges.contracts.filter.region")}
              options={Object.keys(REGIONS).map(r => ({ label: r, value: r }))}
              selected={filterRegions}
              onChange={setFilterRegions}
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead className="bg-muted/10 border-b border-muted/30">
              <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground">
                <th className="px-6 py-4 font-bold">{t("flanges.contracts.list.table.status")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.volume")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.contract")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.supplier")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.region")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.country")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.destination")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.incoterm")}</th>
                <th className="px-4 py-4 font-bold">{t("flanges.contracts.list.table.validity")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-muted/20">
              {filtered.map((c, rowIdx) => (
                <tr 
                  key={c.id} 
                  onClick={() => navigate({ to: '/flanges/contracts/$id', params: { id: c.id } })}
                  className={cn(
                    "hover:bg-primary/5 transition-colors group cursor-pointer",
                    rowIdx % 2 === 0 ? "bg-white" : "bg-muted/30"
                  )}
                >
                  <td className="px-6 py-5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger className="outline-none">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide cursor-pointer hover:opacity-80 transition-opacity ${statusColor[getEffectiveStatus(c)] || ""}`}>
                            {t(`flanges.contracts.status.${getEffectiveStatus(c)}` as any)}
                          </span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "draft")}>
                            <span className="text-info font-medium">{t("flanges.contracts.status.draft")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "negotiating")}>
                            <span className="text-warning font-medium">{t("flanges.contracts.status.negotiating")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "active")}>
                            <span className="text-success font-medium">{t("flanges.contracts.status.active")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "consumed")}>
                            <span className="text-destructive font-medium">{t("flanges.contracts.status.consumed")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "expired")}>
                            <span className="text-muted-foreground font-medium">{t("flanges.contracts.status.expired")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "inactive")}>
                            <span className="text-secondary-foreground font-medium">{t("flanges.contracts.status.inactive")}</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button onClick={(e) => { e.stopPropagation(); }} variant="outline" size="sm" className="h-6 w-7 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/20 transition-all shadow-sm rounded bg-white" title={t("flanges.contracts.clone.button")}>
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t("flanges.contracts.clone.title")}</AlertDialogTitle>
                            <AlertDialogDescription>
                              {t("flanges.contracts.clone.desc")}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel onClick={(e) => e.stopPropagation()}>{t("common.cancel")}</AlertDialogCancel>
                            <AlertDialogAction onClick={(e) => { e.stopPropagation(); cloneContract(c.id); }}>{t("common.confirm")}</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                      {c.status === "Eliminado" ? (
                        <Button onClick={(e) => { e.stopPropagation(); updateStatus(c.id, "active"); }} variant="outline" size="sm" className="h-6 w-7 p-0 text-muted-foreground hover:text-success hover:bg-success/10 hover:border-success/20 transition-all shadow-sm rounded bg-white ml-1" title={t("flanges.contracts.list.restore")}>
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button onClick={(e) => { e.stopPropagation(); if(window.confirm(t("common.confirmDelete"))) updateStatus(c.id, "Eliminado"); }} variant="outline" size="sm" className="h-6 w-7 p-0 text-muted-foreground hover:text-danger hover:bg-danger/10 hover:border-danger/20 transition-all shadow-sm rounded bg-white ml-1" title={t("flanges.contracts.list.delete")}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-5">
                    <div className="w-[240px]">
                      <ContractBar contract={c} projects={projects} />
                    </div>
                  </td>
                  <td className="px-4 py-5">
                    <div className="flex flex-col gap-1.5">
                      <span className="font-mono text-[12.5px] font-medium text-foreground tracking-tight leading-none">
                        {(c.contractName || c.id).split('-').slice(0, -1).join('-')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-muted/60 text-[10px] font-medium text-muted-foreground tracking-wider">
                          {(c.contractName || c.id).split('-').slice(-1)[0]}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-5">
                    <div className="flex flex-col gap-1">
                      <span className="text-foreground text-[14px]">{c.supplierName}</span>
                      <Badge variant="outline" className={cn(
                        "w-fit text-[9px] uppercase tracking-wider",
                        c.componentType === "door_frames" ? "bg-chart-2/10 text-chart-2 border-chart-2/20" : "bg-chart-4/10 text-chart-4 border-chart-4/20"
                      )}>
                        {c.componentType === "door_frames" ? "Door Frame" : "Flange"}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-4 py-5 text-[13px] text-muted-foreground font-medium">
                    {Object.keys(REGIONS).find(r => REGIONS[r].includes(c.supplierCountry)) || "N/A"}
                  </td>
                  <td className="px-4 py-5">
                    <div className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
                      <Globe2 className="h-3.5 w-3.5 opacity-70" /> {COUNTRY_NAMES[c.supplierCountry] || c.supplierCountry}
                    </div>
                  </td>
                  <td className="px-4 py-5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                      {c.allowedManufacturers.slice(0, 2).map(m => {
                        const tm = manufacturers.find(x => x.id === m.manufacturerId);
                        return (
                          <Badge key={m.manufacturerId} variant="secondary" className="font-medium bg-muted/40 text-foreground border-border/50 text-[10.5px] px-2 h-5 flex items-center gap-1 hover:bg-muted/60 transition-colors max-w-[180px] truncate">
                            <Factory className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                            <span className="truncate">{tm ? tm.name : m.manufacturerId}</span>
                          </Badge>
                        );
                      })}
                      {c.allowedManufacturers.length > 2 && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <Badge
                              variant="secondary"
                              className="font-bold bg-primary/10 text-primary border-primary/20 text-[10.5px] px-2 h-5 flex items-center gap-1 cursor-pointer hover:bg-primary/20 transition-colors select-none"
                            >
                              +{c.allowedManufacturers.length - 2} {t("common.more")}
                            </Badge>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-72 p-0 shadow-xl border border-border/80 rounded-xl overflow-hidden"
                            align="start"
                            side="bottom"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="px-4 py-2.5 bg-muted/30 border-b border-border/60">
                              <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest">
                                {t("flanges.contracts.list.allManufacturers")} ({c.allowedManufacturers.length})
                              </p>
                            </div>
                            <div className="max-h-64 overflow-y-auto divide-y divide-border/40">
                              {c.allowedManufacturers.map((m, idx) => {
                                const tm = manufacturers.find(x => x.id === m.manufacturerId);
                                return (
                                  <div key={m.manufacturerId} className={cn(
                                    "flex items-center justify-between px-4 py-2.5 text-[12px] hover:bg-muted/20 transition-colors",
                                    idx < 2 ? "bg-primary/5" : ""
                                  )}>
                                    <div className="flex items-center gap-2 min-w-0">
                                      <Factory className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                      <span className="font-medium truncate">{tm ? tm.name : m.manufacturerId}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                      {m.incoterm && (
                                        <Badge variant="outline" className="text-[9px] font-bold px-1.5 h-4 bg-background">
                                          {m.incoterm}
                                        </Badge>
                                      )}
                                      {tm?.country && (
                                        <span className="text-[10px] text-muted-foreground font-medium">{COUNTRY_NAMES[tm.country] || tm.country}</span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-5 text-muted-foreground text-[12.5px] font-medium whitespace-nowrap">
                    {c.incoterm || <span className="text-primary font-semibold italic text-[11px] bg-primary/5 px-2 py-0.5 rounded-full">{t("common.multiple")}</span>}
                  </td>
                  <td className="px-4 py-5 text-muted-foreground text-[12.5px] font-medium whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" /> 
                      {c.validUntil.includes('/') ? `${c.validUntil.split('/')[0]}/${c.validUntil.split('/')[1]}/${c.validUntil.split('/')[2]?.slice(-2) || ''}` : `${c.validUntil.split('-')[2]}/${c.validUntil.split('-')[1]}/${c.validUntil.split('-')[0]?.slice(-2) || ''}`}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={9} className="px-6 py-12 text-center text-muted-foreground">{t("flanges.contracts.list.noContracts")}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Legend */}
        <div className="px-6 py-4 border-t border-muted/30 bg-muted/5 flex items-center gap-6 text-[12px] font-medium text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-success shadow-sm" />{t("flanges.contracts.legend.consumed")}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-warning shadow-sm" />{t("flanges.contracts.legend.pending")}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/20 shadow-sm" />{t("flanges.contracts.legend.remaining")}</span>
        </div>
      </Card>
    </PageShell>
  );
}


