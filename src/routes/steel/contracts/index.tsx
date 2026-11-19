import { useState, useMemo, useEffect } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Globe2, Globe, Layers, Euro, DollarSign, Filter, Calendar, ChevronDown, FilterX, Check, ChevronsUpDown, Factory, MapPin, Trash2, Copy, Coins, Info, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarUI } from "@/components/ui/calendar";
import { format, parse } from "date-fns";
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
import { REGIONS, COUNTRY_NAMES, AVAILABLE_STEEL_GRADES } from "@/lib/constants";
import { getEffectiveStatus, type Contract, type MonthlyQuota, type TowerBatchSurcharges, NORDEX_TOWER_MODELS } from "@/lib/types";
import { AddSurchargeDialog, type SurchargeItem } from "@/components/steel-add-surcharge-dialog";
import { getMasterScheduleProjects } from "@/functions/projects";
import { type Project } from "@/lib/types";
import { useI18n } from "@/lib/i18n";


import { getSteelContracts, createSteelContract, deleteSteelContract, updateSteelContractStatus } from "@/functions/steel-contracts";
import { getTowerManufacturers } from "@/functions/projects";
import { getSteelSuppliers } from "@/functions/suppliers";

export const Route = createFileRoute("/steel/contracts/")({
  loader: async () => {
    const { projects, contracts } = await import("@/functions/steel-contracts").then(m => m.getSteelDemandProjects());
    const [manufacturersList, suppliersList] = await Promise.all([
      getTowerManufacturers(),
      getSteelSuppliers()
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
  const consumed = contract.consumedVolumeT;
  const pending = projects
    .filter(p => p.contractAssignments?.some(a => a.contractId === contract.id))
    .filter(p => ["cao", "pre_release", "pre_approved"].includes(p.status))
    .reduce((sum, p) => {
      const assignment = p.contractAssignments?.find(a => a.contractId === contract.id);
      return sum + (assignment?.tonnageAssigned || 0);
    }, 0);
  const total = contract.targetVolumeT;
  const remaining = Math.max(total - consumed - pending, 0);

  const pctConsumed = (consumed / total) * 100;
  const pctPending = (pending / total) * 100;
  const pctRemaining = (remaining / total) * 100;

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v));

  return (
    <div className="w-full min-w-[240px] max-w-[280px]">
      <div className="flex justify-between items-end mb-1.5 px-0.5">
        <span className="text-[12.5px] font-semibold text-foreground">
          {fmt(total)} <span className="text-[10.5px] text-muted-foreground font-medium uppercase tracking-wider ml-0.5">tons</span>
        </span>
        <span className="text-[11px] font-medium text-success bg-success/10 px-1.5 py-0.5 rounded-md">
          {Math.round(pctConsumed)}% {t("steel.contracts.legend.consumed")}
        </span>
      </div>
      <div className="h-2 w-full bg-muted/20 overflow-hidden rounded-full flex shadow-inner">
        <div className="h-full bg-success transition-all duration-500" style={{ width: `${pctConsumed}%` }} title={`${t("steel.contracts.tooltip.consumed")}: ${fmt(consumed)} tons`} />
        <div className="h-full bg-warning transition-all duration-500" style={{ width: `${pctPending}%` }} title={`${t("steel.contracts.tooltip.pending")}: ${fmt(pending)} tons`} />
      </div>
      <div className="flex gap-4 text-[11px] mt-1.5 text-muted-foreground font-medium px-0.5">
        <span className="flex items-center gap-1.5" title={t("steel.contracts.tooltip.consumed")}>
          <span className="h-2 w-2 rounded-full bg-success shadow-sm" />
          {fmt(consumed)} tons
        </span>
        {pending > 0 && (
          <span className="flex items-center gap-1.5" title={t("steel.contracts.tooltip.pending")}>
            <span className="h-2 w-2 rounded-full bg-warning shadow-sm" />
            {fmt(pending)} tons
          </span>
        )}
        <span className="flex items-center gap-1.5 ml-auto" title={t("steel.contracts.tooltip.remaining")}>
          <span className="h-2 w-2 rounded-full bg-muted-foreground/30 shadow-sm" />
          {fmt(remaining)} tons
        </span>
      </div>
    </div>
  );
}

// ============================================================
// PREDEFINED CONDITIONS
// ============================================================
const PREDEFINED_CONDITIONS = [
  "Base Price",
  "Thickness",
  "Weight",
  "Length",
  "Z-Testing",
  "Base Metal Surcharge",
  "Alloy Surcharge",
  "Quality Grade",
  "Tower Model",
  "Custom..."
];

const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];
const PAYMENT_TERMS = ["Net 30 days", "Net 45 days", "Net 60 days", "EOM + 30 days", "EOM + 45 days", "EOM + 60 days", "120 Days after arrival", "LC 120 days from B/L date", "Advance Payment", "LC at sight", "Custom..."];

// ============================================================
// New Contract Dialog
// ============================================================
function NewContractDialog({ onAdd, contracts, manufacturersDb = [], suppliersDb = [], projects = [] }: { onAdd: (c: Contract) => void, contracts: Contract[], manufacturersDb?: { id: string, name: string, country: string, region: string }[], suppliersDb?: any[], projects?: Project[] }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const steps = ["general", "pricing", "logistics", "technical"];
  const [supplier, setSupplier] = useState("");
  const [country, setCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [volume, setVolume] = useState("");
  const [orderCutOff, setOrderCutOff] = useState("");
  const [productionTime, setProductionTime] = useState("4");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [allowedManufacturersMap, setAllowedManufacturersMap] = useState<Record<string, { id: string, incoterm: string, freightCost: string, moq: string, transitTime: string, paymentTerms: string }[]>>({});
  const [manufacturerDrafts, setManufacturerDrafts] = useState<Record<string, { id: string, incoterm: string, freightCost: string, moq: string, transitTime: string, paymentTerms: string }>>({});
  
  const addRegion = (r: string) => {
    if (!r || allowedManufacturersMap[r]) return;
    setAllowedManufacturersMap(prev => ({ ...prev, [r]: [] }));
    setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", incoterm: "", freightCost: "", moq: "", transitTime: "", paymentTerms: "" } }));
  };
  
  const updateManufacturerDraft = (r: string, field: "id" | "incoterm" | "freightCost" | "moq" | "transitTime" | "paymentTerms", val: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r] || { id: "", incoterm: "", freightCost: "", moq: "", transitTime: "", paymentTerms: "" };
      const updated = { ...draft, [field]: val };
      if (field === "incoterm" && ["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(val)) {
        updated.freightCost = "";
      }
      return { ...prev, [r]: updated };
    });
  };

  const addManufacturer = (r: string) => {
    const draft = manufacturerDrafts[r];
    if (!draft || !draft.id || !draft.paymentTerms) return;
    if (!isGlobalIncoterm && !draft.incoterm) return;
    if (allowedManufacturersMap[r]?.some(m => m.id === draft.id)) return;
    setAllowedManufacturersMap(prev => ({ ...prev, [r]: [...prev[r], { ...draft }] }));
    setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", incoterm: "", freightCost: "", moq: "", transitTime: "", paymentTerms: "" } }));
  };
  
  const removeManufacturer = (r: string, id: string) => {
    setAllowedManufacturersMap(prev => ({ ...prev, [r]: prev[r].filter(x => x.id !== id) }));
  };

  const preventInvalidNumberKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['e', 'E', '+', '-'].includes(e.key)) {
      e.preventDefault();
    }
  };
  
  const removeRegion = (r: string) => {
    const next = { ...allowedManufacturersMap };
    delete next[r];
    setAllowedManufacturersMap(next);
    
    const nextDrafts = { ...manufacturerDrafts };
    delete nextDrafts[r];
    setManufacturerDrafts(nextDrafts);
  };
  const [incoterm, setIncoterm] = useState("FCA");
  const [isGlobalIncoterm, setIsGlobalIncoterm] = useState(true);
  const [minThick, setMinThick] = useState("");
  const [maxThick, setMaxThick] = useState("");
  const [maxWidth, setMaxWidth] = useState("");
  const [maxLength, setMaxLength] = useState("");
  const [maxWeight, setMaxWeight] = useState("");
  const [steelGrades, setSteelGrades] = useState<string[]>([]);
  const [newGradeInput, setNewGradeInput] = useState("");
  const [contractCurrency, setContractCurrency] = useState("EUR");
  const [contractExchangeRate, setContractExchangeRate] = useState("1.0");
  const [currencies, setCurrencies] = useState([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "General Baseline", incoterm: "" }]);
  const [surcharges, setSurcharges] = useState<SurchargeItem[]>([]);
  const [towerBatchSurcharges, setTowerBatchSurcharges] = useState<TowerBatchSurcharges>({
    tower1: 80,
    tower2: 50,
    tower3: 30,
    tower4: 15,
    towerOver4: 0,
  });

  // Quotation Strategy (Europe: technical_plate vs Asia: tower_model)
  const [pricingStrategy, setPricingStrategy] = useState<"technical_plate" | "tower_model">("technical_plate");

  const [towerPriceRules, setTowerPriceRules] = useState<Array<{ id: string; name: string; towers: string[]; price: string; notes?: string }>>([
    {
      id: "rule-1",
      name: "Rate 1",
      towers: [],
      price: "",
      notes: ""
    }
  ]);
  const [ruleSearchTerms, setRuleSearchTerms] = useState<Record<string, string>>({});

  const isAsianCountry = (c: string) => {
    const uc = (c || "").toUpperCase();
    return ["CN", "IN", "VN", "JP", "KR", "SG", "TW", "MY", "ID", "TH", "CHINA", "INDIA", "VIETNAM", "JAPAN", "SOUTH KOREA"].some(x => uc.includes(x));
  };

  // Full Tower extraction directly from Master Schedule projects
  const availableFullTowers = useMemo(() => {
    const fromProjects = (projects || []).flatMap(p => [
      p.towerType,
      ...(p.towers || []).map(t => t.model)
    ]).filter(Boolean);

    const fallbackFullTowers = [
      "N163/5.X - 118m - TS118",
      "N163/5.X - 164m - TS164",
      "N163/6.X - 118m - TS118",
      "N163/6.X - 164m - TS164",
      "N149/5.X - 105m - TS105",
      "N149/5.X - 125m - TS125",
      "N149/5.X - 164m - TS164",
      "N149/4.0-4.5 - 105m - TS105",
      "N149/4.0-4.5 - 125m - TS125",
      "N155/4800 - 120m - TS120",
      "N155/5.X - 120m - TS120",
      "N175/6.X - 112m - TS112",
      "N175/6.X - 179m - TS179",
      "N133/4800 - 110m - TS110",
      "N131/3900 - 106m - TS106",
      "N131/3600 - 106m - TS106",
      "N117/3600 - 106m - TS106",
      "N117/3000 - 91m - TS91",
      "N80/2500 - 80m - TS80",
    ];

    const combined = Array.from(new Set([...fromProjects, ...fallbackFullTowers]));
    return combined.filter(t => t && t !== "Generic" && t !== "-").sort();
  }, [projects]);

  // Mapping towers to their assigned rule
  const assignedTowerMap = useMemo(() => {
    const map = new Map<string, { ruleId: string; ruleName: string }>();
    towerPriceRules.forEach(r => {
      r.towers.forEach(t => map.set(t, { ruleId: r.id, ruleName: r.name }));
    });
    return map;
  }, [towerPriceRules]);


  const addTowerPriceRule = (initialTowers: string[] = [], defaultName?: string, defaultPrice: string = "") => {
    const newId = `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextNum = towerPriceRules.length + 1;
    setTowerPriceRules(prev => [
      ...prev,
      {
        id: newId,
        name: defaultName || (lang === "es" ? `Tarifa ${nextNum}` : `Rate ${nextNum}`),
        towers: initialTowers,
        price: defaultPrice,
        notes: ""
      }
    ]);
  };

  const removeTowerPriceRule = (ruleId: string) => {
    setTowerPriceRules(prev => prev.filter(r => r.id !== ruleId));
  };

  const updateTowerPriceRule = (ruleId: string, updates: Partial<{ name: string; price: string; notes?: string; towers: string[] }>) => {
    setTowerPriceRules(prev => prev.map(r => r.id === ruleId ? { ...r, ...updates } : r));
  };

  const toggleTowerInRule = (ruleId: string, tower: string) => {
    setTowerPriceRules(prev => prev.map(r => {
      if (r.id !== ruleId) {
        return {
          ...r,
          towers: r.towers.filter(t => t !== tower)
        };
      }
      const exists = r.towers.includes(tower);
      return {
        ...r,
        towers: exists ? r.towers.filter(t => t !== tower) : [...r.towers, tower]
      };
    }));
  };

  const selectAllAvailableInRule = (ruleId: string, searchFilter: string) => {
    const term = searchFilter.trim().toLowerCase();
    const candidateTowers = availableFullTowers.filter(t => {
      if (term && !t.toLowerCase().includes(term)) return false;
      const owner = assignedTowerMap.get(t);
      return !owner || owner.ruleId === ruleId;
    });

    setTowerPriceRules(prev => prev.map(r => {
      if (r.id !== ruleId) return r;
      const combined = Array.from(new Set([...r.towers, ...candidateTowers]));
      return { ...r, towers: combined };
    }));
  };

  const deselectAllInRule = (ruleId: string) => {
    setTowerPriceRules(prev => prev.map(r => r.id === ruleId ? { ...r, towers: [] } : r));
  };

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

  const handleContractCurrencyChange = (newCur: string) => {
    setContractCurrency(newCur);
    if (newCur === "EUR") setContractExchangeRate("1.0");
    else if (newCur === "USD") setContractExchangeRate("1.08");
    else if (newCur === "CNY") setContractExchangeRate("7.82");
    else if (newCur === "INR") setContractExchangeRate("90.50");
    else if (newCur === "GBP") setContractExchangeRate("0.85");
  };

  const addCurrency = () => {
    setCurrencies([...currencies, { currency: contractCurrency, basePrice: "", type: "Base Price", conditions: "General Baseline", incoterm: "" }]);
  };
  const updateCurrency = (index: number, field: string, value: string) => {
    const newCurrencies = [...currencies];
    newCurrencies[index] = { ...newCurrencies[index], [field]: value };
    
    // Auto-sync conditions with type unless it's Custom
    if (field === "type") {
      if (value !== "Custom...") {
        newCurrencies[index].conditions = value;
      } else {
        newCurrencies[index].conditions = "";
      }
    }
    
    setCurrencies(newCurrencies);
  };
  const removeCurrency = (index: number) => {
    if (currencies.length > 1) {
      setCurrencies(currencies.filter((_, i) => i !== index));
    }
  };

  const isPricingValid = pricingStrategy === "tower_model"
    ? towerPriceRules.length > 0 && towerPriceRules.every(r => r.towers.length > 0 && Boolean(r.price) && parseFloat(r.price.toString()) > 0)
    : Boolean(
        minThick &&
        maxThick &&
        maxWidth &&
        maxLength &&
        (steelGrades.length > 0 || newGradeInput.trim()) &&
        currencies.length > 0 &&
        currencies.some(c => (c.type === "Base Price" || !c.type) && c.basePrice && parseFloat(c.basePrice.toString()) > 0)
      );

  const isValid = Boolean(
    supplier.trim() && 
    country && 
    volume && 
    parseFloat(volume) > 0 &&
    (productionTime || "4") && 
    validFrom && 
    validUntil &&
    (!isGlobalIncoterm || incoterm || "FCA") &&
    (Object.values(allowedManufacturersMap).some(manufacturers => manufacturers.length > 0) ||
     Object.values(manufacturerDrafts).some(d => Boolean(d && d.id))) &&
    isPricingValid
  );

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    // 1. Auto-commit pending grade input if any
    let effectiveGrades = [...steelGrades];
    if (newGradeInput.trim()) {
      const g = newGradeInput.trim().toUpperCase();
      if (!effectiveGrades.includes(g)) {
        effectiveGrades.push(g);
        setSteelGrades(effectiveGrades);
        setNewGradeInput("");
      }
    }

    // Auto-extract quality grade if technical plate and no grades explicitly added
    if (pricingStrategy === "technical_plate" && effectiveGrades.length === 0) {
      currencies.forEach(c => {
        if (c.type === "Quality Grade" && c.conditions) {
          const cleanG = c.conditions.replace(/^(Grade: |Grado: )/i, "").trim().toUpperCase();
          if (cleanG && cleanG !== "QUALITY GRADE" && !effectiveGrades.includes(cleanG)) {
            effectiveGrades.push(cleanG);
          }
        }
      });
      if (effectiveGrades.length > 0) {
        setSteelGrades(effectiveGrades);
      }
    }

    // 2. Auto-commit any in-progress manufacturer draft in logistics
    const currentMap = { ...allowedManufacturersMap };
    let hasDraftCommitted = false;
    Object.entries(manufacturerDrafts).forEach(([regionKey, draft]) => {
      if (draft && draft.id) {
        const existing = currentMap[regionKey] || [];
        if (!existing.some(m => m.id === draft.id)) {
          currentMap[regionKey] = [
            ...existing,
            {
              ...draft,
              paymentTerms: draft.paymentTerms || "60 days",
              incoterm: draft.incoterm || incoterm || "FCA",
            }
          ];
          hasDraftCommitted = true;
        }
      }
    });
    if (hasDraftCommitted) {
      setAllowedManufacturersMap(currentMap);
    }

    // 3. Fallback defaults for global incoterm / production time if empty
    const effProductionTime = productionTime || "4";
    const effIncoterm = incoterm || (isGlobalIncoterm ? "FCA" : "");

    // 4. Detailed Missing Fields validation with step tracking
    const missingFields: { step: number; message: string }[] = [];

    // General (Step 0)
    if (!supplier.trim()) {
      missingFields.push({
        step: 0,
        message: lang === "es" ? "Paso 1 (General): Selecciona un Proveedor" : "Step 1 (General): Select a Supplier"
      });
    }
    if (!country) {
      missingFields.push({
        step: 0,
        message: lang === "es" ? "Paso 1 (General): Selecciona el País de Origen" : "Step 1 (General): Select Origin Country"
      });
    }
    if (!validFrom) {
      missingFields.push({
        step: 0,
        message: lang === "es" ? "Paso 1 (General): Fecha 'Válido Desde' obligatoria" : "Step 1 (General): 'Valid From' date required"
      });
    }
    if (!validUntil) {
      missingFields.push({
        step: 0,
        message: lang === "es" ? "Paso 1 (General): Fecha 'Válido Hasta' obligatoria" : "Step 1 (General): 'Valid Until' date required"
      });
    }
    if (!volume || parseFloat(volume) <= 0) {
      missingFields.push({
        step: 0,
        message: lang === "es" ? "Paso 1 (General): Indica el Volumen Objetivo (t)" : "Step 1 (General): Specify Target Volume (t)"
      });
    }
    if (!effProductionTime || parseFloat(effProductionTime) <= 0) {
      missingFields.push({
        step: 0,
        message: lang === "es" ? "Paso 1 (General): Indica el Tiempo de Producción (semanas)" : "Step 1 (General): Specify Production Time (weeks)"
      });
    }

    // Pricing (Step 1)
    if (pricingStrategy === "tower_model") {
      if (towerPriceRules.length === 0) {
        missingFields.push({
          step: 1,
          message: lang === "es" ? "Paso 2 (Precios): Añade al menos una Tarifa" : "Step 2 (Pricing): Add at least one Rate"
        });
      } else {
        towerPriceRules.forEach((rule, idx) => {
          if (rule.towers.length === 0) {
            missingFields.push({
              step: 1,
              message: lang === "es" 
                ? `Paso 2 (Precios): Asigna al menos un modelo de torre a '${rule.name || `Tarifa ${idx + 1}`}'`
                : `Step 2 (Pricing): Assign at least one tower model to '${rule.name || `Rate ${idx + 1}`}'`
            });
          }
          if (!rule.price || parseFloat(rule.price.toString()) <= 0) {
            missingFields.push({
              step: 1,
              message: lang === "es" 
                ? `Paso 2 (Precios): Indica un precio válido para '${rule.name || `Tarifa ${idx + 1}`}'`
                : `Step 2 (Pricing): Specify a valid price for '${rule.name || `Rate ${idx + 1}`}'`
            });
          }
        });
      }
    } else {
      if (currencies.length === 0 || currencies.some(c => !c.basePrice || parseFloat(c.basePrice.toString()) <= 0)) {
        missingFields.push({
          step: 1,
          message: lang === "es" ? "Paso 2 (Precios): Indica el Coste/Precio Base del contrato (€/t)" : "Step 2 (Pricing): Specify Contract Base Price (€/t)"
        });
      }
    }

    // Logistics (Step 2)
    if (isGlobalIncoterm && !effIncoterm) {
      missingFields.push({
        step: 2,
        message: lang === "es" ? "Paso 3 (Logística): Selecciona el Incoterm Global" : "Step 3 (Logistics): Select Global Incoterm"
      });
    }
    const hasAnyManufacturer = Object.values(currentMap).some(mfs => mfs.length > 0);
    if (!hasAnyManufacturer) {
      missingFields.push({
        step: 2,
        message: lang === "es" 
          ? "Paso 3 (Logística): Añade al menos una región y un fabricante de torre (torrero permitido)"
          : "Step 3 (Logistics): Add at least one region and select an allowed tower manufacturer"
      });
    }

    // Technical (Step 3) - for technical_plate
    if (pricingStrategy === "technical_plate") {
      if (!minThick) missingFields.push({ step: 3, message: lang === "es" ? "Paso 4 (Técnico): Indica el Espesor Mínimo (mm)" : "Step 4 (Technical): Specify Min. thickness (mm)" });
      if (!maxThick) missingFields.push({ step: 3, message: lang === "es" ? "Paso 4 (Técnico): Indica el Espesor Máximo (mm)" : "Step 4 (Technical): Specify Max. thickness (mm)" });
      if (!maxWidth) missingFields.push({ step: 3, message: lang === "es" ? "Paso 4 (Técnico): Indica el Ancho Máximo (mm)" : "Step 4 (Technical): Specify Max. width (mm)" });
      if (!maxLength) missingFields.push({ step: 3, message: lang === "es" ? "Paso 4 (Técnico): Indica la Longitud Máxima (mm)" : "Step 4 (Technical): Specify Max. length (mm)" });
      if (effectiveGrades.length === 0) {
        missingFields.push({
          step: 3,
          message: lang === "es" 
            ? "Paso 4 (Técnico): Añade al menos un Grado de Acero (ej. S355M)" 
            : "Step 4 (Technical): Add at least one Steel Grade (e.g. S355M)"
        });
      }
    }

    if (missingFields.length > 0) {
      // Auto-navigate directly to the first step containing an error!
      setActiveStep(missingFields[0].step);

      toast.error(t("steel.contracts.new.missingFieldsTitle") || "Campos requeridos pendientes", {
        description: (lang === "es"
          ? "Por favor completa los siguientes campos obligatorios:\n\n• "
          : "Please complete the following required fields:\n\n• ") + missingFields.map(m => m.message).join("\n• "),
        duration: 9000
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

    const newContract: Contract = {
      id: crypto.randomUUID(),
      contractName: `${cleanSupplier}-${yearStr}-${sequenceNum}`,
      supplierName: supplier,
      supplierCountry: country || "XX",
      status: "active",
      year: parseInt(yearStr) || 2026,
      targetVolumeT: parseInt(volume) || 50000,
      consumedVolumeT: 0,
      currencies: pricingStrategy === "tower_model"
        ? towerPriceRules.flatMap((rule, rIdx) =>
            rule.towers.map(tower => ({
              type: "Tower Model",
              currency: contractCurrency,
              basePrice: parseFloat(rule.price.toString()) || 0,
              conditions: tower,
              incoterm: rule.name || `Combination ${rIdx + 1}`
            }))
          )
        : currencies
            .filter(c => !c.type || c.type === "Base Price")
            .map(c => ({
              type: "Base Price",
              currency: c.currency || contractCurrency,
              basePrice: parseFloat(c.basePrice) || 0,
              conditions: c.conditions || "Base price",
              incoterm: isGlobalIncoterm ? undefined : (c.incoterm || undefined)
            })),
      primaryCurrency: contractCurrency,
      exchangeRate: contractCurrency === "EUR" ? 1.0 : (parseFloat(contractExchangeRate) || 1.0),
      validFrom: formatDateForSave(validFrom) || "2026-07-01",
      validUntil: formatDateForSave(validUntil) || "2027-06-30",
      productionTimeWeeks: parseInt(productionTime) || 4,
      orderCutOffDate: orderCutOff || undefined,
      ...(isGlobalIncoterm ? { globalIncoterm: incoterm || "FCA" } : {}),
      surcharges: [
        ...surcharges.map((s, idx) => ({
          id: s.id || `S-${idx}`,
          type: s.type || "custom",
          description: s.description || "",
          isIndexed: Boolean(s.isIndexed),
          currency: s.currency || contractCurrency,
          amount: Number(s.amount) || 0,
          indexSource: s.indexSource || "",
          formula: s.formula || "",
        })),
        ...currencies
          .filter(c => c.type && c.type !== "Base Price")
          .map((c, idx) => ({
            id: `S-legacy-${idx}`,
            type: c.type.toLowerCase().replace(/ /g, "_"),
            description: `${c.type} ${c.conditions || ""}`.trim().replace(/^Quality Grade Grade:/i, "Quality Grade:"),
            isIndexed: false,
            currency: contractCurrency,
            amount: parseFloat(c.basePrice) || 0,
            indexSource: "",
            formula: ""
          }))
      ],
      towerBatchSurcharges,
      notes: additionalConditions || undefined,
      allowedManufacturers: Object.entries(allowedManufacturersMap).flatMap(([region, mfs]) => mfs.map(m => ({
        region,
        manufacturerId: m.id,
        moq: m.moq ? parseInt(m.moq) : undefined,
        transitTime: m.transitTime ? parseInt(m.transitTime) : undefined,
        paymentTerms: m.paymentTerms,
        ...(isGlobalIncoterm ? { freightCost: m.freightCost ? parseFloat(m.freightCost) : undefined } : { incoterm: m.incoterm || "FCA", freightCost: m.freightCost ? parseFloat(m.freightCost) : undefined })
      }))),
      plateConditions: {
        minThickness: parseInt(minThick) || 0,
        maxThickness: parseInt(maxThick) || 0,
        maxWidth: parseInt(maxWidth) || 0,
        maxLength: parseInt(maxLength) || 0,
        maxWeight: parseFloat(maxWeight) || 0,
        steelGrades: effectiveGrades,
        flangeTypes: [],
      },
      monthlyQuotas: hasQuotas ? monthlyQuotas.map(q => ({
        month: q.month,
        maxTonnage: Number(q.maxTonnage) || 0,
        consumed: Number(q.consumed) || 0,
        regionScope: q.regionScope || "Global",
      })) : [],
      consumptionHistory: [],
      negotiations: [
        { id: `N-${Date.now()}`, date: new Date().toISOString().slice(0, 10), description: additionalConditions ? `${t("steel.contracts.new.draftCreated")} ${supplier}\n\n${t("steel.contracts.new.additionalNotes")} ${additionalConditions}` : `${t("steel.contracts.new.draftCreated")} ${supplier}`, year: 2026, outcome: "pending" },
      ],
    };

    try {
      setIsSaving(true);
      const res = await createSteelContract({ data: newContract });
      newContract.id = res.id;
      onAdd(newContract);
      setOpen(false);
      setSupplier(""); setCountry(""); setVolume(""); setIncoterm("FCA"); setIsGlobalIncoterm(true);
      setContractCurrency("EUR"); setCurrencies([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "General Baseline", incoterm: "" }]);
      setSurcharges([]);
      setTowerBatchSurcharges({ tower1: 80, tower2: 50, tower3: 30, tower4: 15, towerOver4: 0 });
      setHasQuotas(false); setMonthlyQuotas([]);
      setAllowedManufacturersMap({}); setAdditionalConditions(""); setProductionTime("4");
      setMinThick(""); setMaxThick(""); setMaxWidth(""); setMaxLength(""); setMaxWeight(""); setSteelGrades([]); setNewGradeInput("");
      setTowerPriceRules([{ id: "rule-1", name: "Tarifa 1", towers: [], price: "", notes: "" }]);
      setRuleSearchTerms({});
    } catch (e: any) {
      console.error("Save Contract Error:", e);
      toast.error(e?.message || "Error saving contract to database.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddGrade = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newGradeInput.trim()) {
      e.preventDefault();
      const grade = newGradeInput.trim().toUpperCase();
      if (!steelGrades.includes(grade)) {
        setSteelGrades([...steelGrades, grade]);
      }
      setNewGradeInput("");
    }
  };

  const commitNewGrade = () => {
    if (newGradeInput.trim()) {
      const grade = newGradeInput.trim().toUpperCase();
      if (!steelGrades.includes(grade)) {
        setSteelGrades(prev => [...prev, grade]);
      }
      setNewGradeInput("");
    }
  };

  const selectedSupplierData = suppliersDb.find(x => x.name === supplier);
  const allowedCountries = (selectedSupplierData?.contacts ? Array.from(new Set(selectedSupplierData.contacts.map((c: any) => c.country as string))) : []) as string[];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-primary text-primary-foreground gap-2 h-9 text-[13px] shadow-sm font-medium">
          <Plus className="w-4 h-4" /> {t("steel.contracts.new.btn")}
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
          <DialogTitle className="text-2xl font-bold tracking-tight">{t("steel.contracts.new.title")}</DialogTitle>
          <DialogDescription className="text-muted-foreground mt-1 text-[14px]">{t("steel.contracts.new.subtitle")}</DialogDescription>
        </div>

        <Tabs value={steps[activeStep]} onValueChange={(v) => setActiveStep(steps.indexOf(v))} className="w-full flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-8 py-4 bg-background">
            <TabsContent value="general" className="m-0 space-y-8 max-w-3xl">
              
              {/* SUPPLIER INFORMATION */}
              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">Supplier Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.supplier")} <span className="text-danger">*</span></Label>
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
                        const existing = contracts.find(c => c.supplierName?.toLowerCase() === val.toLowerCase());
                        if (existing) {
                          const exCur = existing.primaryCurrency || existing.currencies?.[0]?.currency || "EUR";
                          setContractCurrency(exCur);
                          setCurrencies(prev => prev.map(c => ({ ...c, currency: exCur })));
                        }
                      }}
                      className="h-10 rounded-md border border-input bg-background px-3 text-[13px] focus:ring-1 focus:ring-primary/30"
                    >
                      <option value="">{t("steel.contracts.new.supplierPlaceholder")}</option>
                      {suppliersDb.map(s => (
                        <option key={s.id} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.country")} <span className="text-danger">*</span></Label>
                    <select
                      value={country}
                      onChange={e => setCountry(e.target.value)}
                      className="w-full h-10 rounded-md border border-input bg-background px-3 text-[13px] font-normal disabled:opacity-50 disabled:cursor-not-allowed focus:ring-1 focus:ring-primary/30"
                      disabled={!supplier || allowedCountries.length <= 1}
                    >
                      {!supplier && <option value="">{t("steel.contracts.new.countryPlaceholder")}</option>}
                      {allowedCountries.map(code => (
                        <option key={code} value={code}>{COUNTRY_NAMES[code] || code}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* CONTRACT PERIOD / PO VALIDITY WINDOW */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-primary" />
                    {t("steel.contracts.new.periodTitle" as never)}
                  </h3>
                  <Badge variant="outline" className="text-[10px] font-semibold text-primary border-primary/20 bg-primary/5">
                    {t("steel.contracts.new.periodBadge" as never)}
                  </Badge>
                </div>

                {/* Clarification Callout */}
                <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-800/40 text-[12px] text-blue-950 dark:text-blue-200 leading-relaxed flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">{t("steel.contracts.new.periodCalloutTitle" as never)}: </span>
                    <span className="text-blue-900/90 dark:text-blue-200/90">{t("steel.contracts.new.periodCalloutDesc" as never)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                  <div className="grid gap-1.5">
                    <Label className="text-[13.5px] font-bold text-foreground">
                      {t("steel.contracts.new.validFrom" as never)} <span className="text-danger">*</span>
                    </Label>
                    <div className="relative">
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="outline" className={cn("w-full h-10 text-[13px] border-input justify-start text-left font-normal focus:ring-1 focus:ring-primary/30", !validFrom && "text-muted-foreground")}>
                            {validFrom ? validFrom : "DD/MM/YYYY"}
                            <Calendar className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarUI
                            mode="single"
                            selected={validFrom ? (function(){
                              const p = validFrom.includes('-') ? validFrom.split('-') : validFrom.split('/');
                              if(p.length !== 3) return undefined;
                              return validFrom.includes('-') ? new Date(parseInt(p[0]), parseInt(p[1])-1, parseInt(p[2])) : new Date(parseInt(p[2]), parseInt(p[1])-1, parseInt(p[0]));
                            })() : undefined}
                            onSelect={(d) => setValidFrom(d ? format(d, "dd/MM/yyyy") : "")}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-tight">
                      {t("steel.contracts.new.validFromSub" as never)}
                    </p>
                  </div>
                  <div className="grid gap-1.5">
                    <Label className="text-[13.5px] font-bold text-foreground">
                      {t("steel.contracts.new.validUntil" as never)} <span className="text-danger">*</span>
                    </Label>
                    <div className="relative">
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button variant="outline" className={cn("w-full h-10 text-[13px] border-input justify-start text-left font-normal focus:ring-1 focus:ring-primary/30", !validUntil && "text-muted-foreground")}>
                            {validUntil ? validUntil : "DD/MM/YYYY"}
                            <Calendar className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarUI
                            mode="single"
                            selected={validUntil ? (function(){
                              const p = validUntil.includes('-') ? validUntil.split('-') : validUntil.split('/');
                              if(p.length !== 3) return undefined;
                              return validUntil.includes('-') ? new Date(parseInt(p[0]), parseInt(p[1])-1, parseInt(p[2])) : new Date(parseInt(p[2]), parseInt(p[1])-1, parseInt(p[0]));
                            })() : undefined}
                            onSelect={(d) => setValidUntil(d ? format(d, "dd/MM/yyyy") : "")}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-tight">
                      {t("steel.contracts.new.validUntilSub" as never)}
                    </p>
                  </div>
                </div>
              </div>

              {/* VOLUME & TIMELINE */}
              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">Volume & Timeline</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.volume")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="9999999" value={volume} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 7) setVolume(e.target.value); }} placeholder={t("steel.contracts.new.volumePlaceholder")} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" />
                  </div>
                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.productionTime")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" value={productionTime} onKeyDown={preventInvalidNumberKeys} onChange={e => setProductionTime(e.target.value)} placeholder={t("steel.contracts.new.productionTimePlaceholder")} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30" />
                  </div>
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.orderCutOff")}</Label>
                    <div className="relative max-w-[calc(50%-12px)]">
                      <select
                        value={orderCutOff}
                        onChange={e => setOrderCutOff(e.target.value)}
                        className="w-full h-10 rounded-md border border-input bg-background px-3 text-[13px] font-normal focus:ring-1 focus:ring-primary/30"
                      >
                        <option value="">{t("steel.contracts.new.orderCutOffPlaceholder")}</option>
                        {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                          <option key={day} value={day.toString()}>{day}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="pricing" className="m-0 space-y-6">
              <div className="max-w-4xl space-y-6">
                
                {/* Unified Currency Control Bar */}
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-primary/20 bg-primary/5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Coins className="w-4 h-4 text-primary" />
                      <span className="text-[13px] font-bold text-foreground">
                        {lang === "es" ? "Moneda Oficial del Contrato" : "Contract Currency"}
                      </span>
                      {supplier && contracts.some(c => c.supplierName?.toLowerCase() === supplier.toLowerCase()) && (
                        <Badge variant="outline" className="text-[10px] bg-background text-primary border-primary/30 font-semibold">
                          {lang === "es" ? `Vinculada a ${supplier}` : `Linked to ${supplier}`}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11.5px] text-muted-foreground">
                      {lang === "es" 
                        ? "Mismo proveedor, misma moneda: todos los precios base y recargos adicionales aplicarán exclusivamente en esta divisa." 
                        : "Same supplier, same currency: all base prices and surcharges will apply in this single currency."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={contractCurrency}
                      onChange={e => handleContractCurrencyChange(e.target.value)}
                      className="h-9 min-w-[130px] rounded-lg border border-input bg-background px-3 text-[13px] font-bold shadow-2xs focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <option value="EUR">EUR (€/t)</option>
                      <option value="USD">USD ($/t)</option>
                      <option value="RMB">RMB (¥/t)</option>
                      <option value="CNY">CNY (¥/t)</option>
                      <option value="INR">INR (₹/t)</option>
                      <option value="GBP">GBP (£/t)</option>
                      <option value="TRY">TRY (₺/t)</option>
                      <option value="BRL">BRL (R$/t)</option>
                      <option value="PLN">PLN (zł/t)</option>
                      <option value="SEK">SEK (kr/t)</option>
                      <option value="DKK">DKK (kr/t)</option>
                      <option value="KRW">KRW (₩/t)</option>
                      <option value="JPY">JPY (¥/t)</option>
                    </select>

                    <div className="flex items-center gap-1.5 bg-background border border-input rounded-lg px-2.5 h-9 shadow-2xs">
                      <span className="text-[11px] font-semibold text-muted-foreground whitespace-nowrap">
                        Exchange Rate (1 € =):
                      </span>
                      <input
                        type="number"
                        step="0.0001"
                        min="0.0001"
                        disabled={contractCurrency === "EUR"}
                        value={contractCurrency === "EUR" ? "1.0" : contractExchangeRate}
                        onChange={e => setContractExchangeRate(e.target.value)}
                        className="w-20 text-right font-mono text-[12.5px] font-bold text-foreground bg-transparent focus:outline-hidden disabled:opacity-60"
                      />
                      <span className="text-[11px] font-bold text-primary">{contractCurrency}</span>
                    </div>
                  </div>
                </div>

                {/* Pricing Strategy Selector: Europe vs Asia */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[13px] font-bold text-foreground">
                      {t("steel.contracts.strategy.title" as never)}
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      {t("steel.contracts.strategy.subtitle" as never)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Option A: Rolling Mill Breakdown (Europe / Rest of World) */}
                    <div
                      onClick={() => setPricingStrategy("technical_plate")}
                      className={cn(
                        "p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 select-none",
                        pricingStrategy === "technical_plate"
                          ? "border-primary bg-primary/5 shadow-xs"
                          : "border-border bg-card hover:border-muted-foreground/30 opacity-80"
                      )}
                    >
                      <div className="flex items-start justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                              <Globe className="w-3.5 h-3.5" />
                            </div>
                            <span className="text-[13.5px] font-bold text-foreground">
                              {t("steel.contracts.strategy.plate.title" as never)}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-muted-foreground leading-relaxed">
                            {t("steel.contracts.strategy.plate.desc" as never)}
                          </p>
                        </div>
                        <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5", pricingStrategy === "technical_plate" ? "border-primary bg-primary text-white" : "border-muted-foreground/40")}>
                          {pricingStrategy === "technical_plate" && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </div>
                      </div>
                    </div>

                    {/* Option B: Tower Model (Asia / Fabricators) */}
                    <div
                      onClick={() => setPricingStrategy("tower_model")}
                      className={cn(
                        "p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 select-none",
                        pricingStrategy === "tower_model"
                          ? "border-primary bg-primary/5 shadow-xs"
                          : "border-border bg-card hover:border-muted-foreground/30 opacity-80"
                      )}
                    >
                      <div className="flex items-start justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                              <Layers className="w-3.5 h-3.5" />
                            </div>
                            <span className="text-[13.5px] font-bold text-foreground">
                              {t("steel.contracts.strategy.tower.title" as never)}
                            </span>
                            <Badge variant="outline" className="text-[9.5px] font-bold text-amber-700 bg-amber-50 border-amber-300">
                              {t("steel.contracts.strategy.tower.badge" as never)}
                            </Badge>
                          </div>
                          <p className="text-[11.5px] text-muted-foreground leading-relaxed">
                            {t("steel.contracts.strategy.tower.desc" as never)}
                          </p>
                        </div>
                        <div className={cn("h-4 w-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5", pricingStrategy === "tower_model" ? "border-primary bg-primary text-white" : "border-muted-foreground/40")}>
                          {pricingStrategy === "tower_model" && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {pricingStrategy === "tower_model" ? (
                  <div className="space-y-4">
                    {/* Clean Action Header */}
                    <div className="p-3.5 rounded-xl border border-border bg-card shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Layers className="w-4 h-4 text-primary shrink-0" />
                        <h4 className="text-[14px] font-bold text-foreground">
                          {lang === "es" ? "Precios por Modelo de Torre (Asia)" : "Prices by Tower Model (Asia)"}
                        </h4>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        onClick={() => addTowerPriceRule([])}
                        className="h-8 text-[11.5px] gap-1.5 bg-primary text-primary-foreground font-semibold shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {lang === "es" ? "Añadir Tarifa" : "Add Rate"}
                      </Button>
                    </div>

                    {/* Rules List */}
                    <div className="space-y-4">
                      {towerPriceRules.map((rule, ruleIdx) => {
                        const ruleSearch = (ruleSearchTerms[rule.id] || "").toLowerCase().trim();
                        const candidateTowers = availableFullTowers.filter(t => !ruleSearch || t.toLowerCase().includes(ruleSearch));

                        return (
                          <div
                            key={rule.id}
                            className="p-4 rounded-xl border border-border/80 bg-background shadow-xs space-y-3 transition-all hover:border-border"
                          >
                            {/* Rule Card Header */}
                            <div className="flex items-center justify-between gap-3 border-b border-border/50 pb-2.5">
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <div className="h-6 w-6 rounded-md bg-primary/10 text-primary flex items-center justify-center font-bold text-[11px] shrink-0">
                                  {ruleIdx + 1}
                                </div>
                                <Input
                                  value={rule.name}
                                  onChange={e => updateTowerPriceRule(rule.id, { name: e.target.value })}
                                  placeholder={t("steel.contracts.rules.ruleName" as never)}
                                  className="h-8 text-[13px] font-bold max-w-sm bg-transparent border-transparent hover:border-border focus:border-primary px-2"
                                />
                                <Badge variant="secondary" className="text-[10px] font-semibold shrink-0">
                                  {t("steel.contracts.rules.towersCount" as never, { count: rule.towers.length })}
                                </Badge>
                              </div>

                              {towerPriceRules.length > 1 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => removeTowerPriceRule(rule.id)}
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-danger hover:bg-danger/10"
                                  title={t("steel.contracts.rules.deleteRule" as never)}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>

                            {/* Price & Notes Row */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                              <div className="sm:col-span-5 space-y-1">
                                <Label className="text-[11.5px] font-bold text-foreground flex items-center gap-1.5">
                                  <DollarSign className="w-3.5 h-3.5 text-primary" />
                                  {t("steel.contracts.rules.rulePrice" as never)} <span className="text-danger">*</span>
                                </Label>
                                <div className="relative">
                                  <Input
                                    type="number"
                                    step="any"
                                    value={rule.price}
                                    onChange={e => updateTowerPriceRule(rule.id, { price: e.target.value })}
                                    placeholder="920"
                                    className="h-9 text-[13.5px] font-bold pr-14 text-right bg-background"
                                  />
                                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground pointer-events-none">
                                    {contractCurrency}/t
                                  </span>
                                </div>
                              </div>

                              <div className="sm:col-span-7 space-y-1">
                                <Label className="text-[11.5px] font-medium text-muted-foreground">
                                  {lang === "es" ? "Notas técnicas (opcional)" : "Technical notes (optional)"}
                                </Label>
                                <Input
                                  value={rule.notes || ""}
                                  onChange={e => updateTowerPriceRule(rule.id, { notes: e.target.value })}
                                  placeholder="E.g. Standard towers with plate up to 50mm..."
                                  className="h-9 text-[12px] bg-background"
                                />
                              </div>
                            </div>

                            {/* Multi-tower selector inside this rule */}
                            <div className="p-3 rounded-lg bg-muted/15 border border-muted/30 space-y-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <span className="text-[11.5px] font-semibold text-foreground flex items-center gap-1.5">
                                  <Layers className="w-3.5 h-3.5 text-primary shrink-0" /> {t("steel.contracts.rules.selectTowers" as never)}:
                                </span>

                                <div className="flex items-center gap-2">
                                  <div className="relative w-48">
                                    <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                      value={ruleSearchTerms[rule.id] || ""}
                                      onChange={e => setRuleSearchTerms(prev => ({ ...prev, [rule.id]: e.target.value }))}
                                      placeholder="Filter towers..."
                                      className="h-7 text-[11px] pl-6 pr-6 bg-background"
                                    />
                                    {ruleSearchTerms[rule.id] && (
                                      <button
                                        type="button"
                                        onClick={() => setRuleSearchTerms(prev => ({ ...prev, [rule.id]: "" }))}
                                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    )}
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => selectAllAvailableInRule(rule.id, ruleSearchTerms[rule.id] || "")}
                                    className="h-7 text-[10.5px] px-2 text-primary hover:bg-primary/5"
                                  >
                                    <Check className="w-3 h-3 mr-1" />
                                    {lang === "es" ? "Seleccionar todas" : "Select all"}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => deselectAllInRule(rule.id)}
                                    disabled={rule.towers.length === 0}
                                    className="h-7 text-[10.5px] px-2 text-muted-foreground hover:text-danger"
                                  >
                                    <X className="w-3 h-3 mr-1" />
                                    {lang === "es" ? "Deseleccionar todas" : "Deselect all"}
                                  </Button>
                                </div>
                              </div>

                              {/* Selected Towers Chips */}
                              {rule.towers.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 p-2 rounded-md bg-background/90 border border-border/50 max-h-24 overflow-y-auto">
                                  {rule.towers.map(tower => (
                                    <Badge
                                      key={tower}
                                      variant="secondary"
                                      className="text-[10.5px] font-mono gap-1.5 pl-2 pr-1 py-0.5 border border-primary/20 bg-primary/5 text-foreground"
                                    >
                                      <span>{tower}</span>
                                      <button
                                        type="button"
                                        onClick={() => toggleTowerInRule(rule.id, tower)}
                                        className="text-muted-foreground hover:text-danger rounded p-0.5"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </Badge>
                                  ))}
                                </div>
                              )}

                              {/* Towers Grid */}
                              <div className="max-h-40 overflow-y-auto border border-border/60 rounded-md p-1.5 bg-background grid grid-cols-1 sm:grid-cols-2 gap-1 select-none">
                                {candidateTowers.map(ft => {
                                  const isSelectedInThisRule = rule.towers.includes(ft);
                                  const owner = assignedTowerMap.get(ft);
                                  const isInOtherRule = Boolean(owner && owner.ruleId !== rule.id);

                                  return (
                                    <div
                                      key={ft}
                                      onClick={() => toggleTowerInRule(rule.id, ft)}
                                      className={cn(
                                        "flex items-center justify-between p-1.5 rounded border text-[11px] cursor-pointer transition-all gap-1.5",
                                        isSelectedInThisRule
                                          ? "border-primary bg-primary/10 text-foreground font-semibold"
                                          : isInOtherRule
                                          ? "border-border/30 bg-muted/10 text-muted-foreground/70 opacity-60 hover:opacity-100"
                                          : "border-border/50 bg-background hover:bg-muted/30 text-foreground"
                                      )}
                                      title={isInOtherRule ? `Currently in ${owner?.ruleName}. Click to move to this rule.` : undefined}
                                    >
                                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                        <Checkbox
                                          checked={isSelectedInThisRule}
                                          onCheckedChange={() => toggleTowerInRule(rule.id, ft)}
                                          className="data-[state=checked]:bg-primary shrink-0 h-3.5 w-3.5"
                                        />
                                        <span className="font-mono text-[10.5px] truncate">{ft}</span>
                                      </div>
                                      {isInOtherRule && (
                                        <Badge variant="outline" className="text-[9px] text-muted-foreground border-border/50 shrink-0">
                                          {owner?.ruleName || "otra regla"}
                                        </Badge>
                                      )}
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
                ) : (
                  <div>
                {/* Section 1: Precios Base (Base Prices) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label className="text-[14px] font-bold text-foreground flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-primary" />
                        {t("steel.contracts.details.basePrices.title") || (lang === "es" ? "Precios Base" : "Base Prices")} <span className="text-danger">*</span>
                      </Label>
                      <p className="text-[12px] text-muted-foreground">
                        {t("steel.contracts.new.pricingDesc") || (lang === "es" ? "Coste base por tonelada de chapa de acero" : "Base cost per ton of plate steel")}
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={addCurrency} className="h-8 text-[12px] px-3 bg-muted/20">
                      <Plus className="w-3.5 h-3.5 mr-1.5" /> {lang === "es" ? "Añadir Precio Base" : "Add Base Price"}
                    </Button>
                  </div>

                  <div className="bg-muted/5 border border-border rounded-xl p-3.5 space-y-2.5 shadow-xs">
                    <div className="hidden md:grid grid-cols-[130px_110px_130px_1fr_40px] gap-3 px-3 pb-1 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                      <div>{t("steel.contracts.details.basePrices.type") || "Tipo"}</div>
                      <div className="text-center">{t("steel.contracts.details.currencies.title") || "Moneda"}</div>
                      <div>{t("steel.contracts.details.basePrices.basePrice") || "Coste"} <span className="text-danger">*</span></div>
                      <div>{t("steel.contracts.details.basePrices.condition") || "Condición / Detalle"}</div>
                      <div></div>
                    </div>

                    {currencies.map((curr, idx) => (
                      <div key={idx} className="grid grid-cols-[130px_110px_130px_1fr_auto] gap-3 items-center bg-background p-2.5 rounded-lg border border-border shadow-xs">
                        <div>
                          <div className="h-9 flex items-center px-2.5 rounded-md border border-border bg-muted/10 text-[12.5px] font-semibold text-foreground">
                            {curr.type || "Base Price"}
                          </div>
                        </div>
                        <div>
                          <select
                            value={curr.currency || contractCurrency}
                            onChange={e => updateCurrency(idx, "currency", e.target.value)}
                            className="h-9 w-full px-2 rounded-md border border-border bg-background text-[12px] font-bold text-foreground focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
                          >
                            <option value="EUR">EUR (€/t)</option>
                            <option value="USD">USD ($/t)</option>
                            <option value="CNY">CNY (¥/t)</option>
                            <option value="GBP">GBP (£/t)</option>
                            <option value="INR">INR (₹/t)</option>
                          </select>
                        </div>
                        <div className="relative">
                          <Input 
                            type="number" 
                            step="any"
                            value={curr.basePrice} 
                            onChange={e => updateCurrency(idx, "basePrice", e.target.value)} 
                            placeholder="0.00" 
                            className="h-9 text-[13px] font-semibold pr-12 text-right" 
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground pointer-events-none">
                            {curr.currency || contractCurrency}
                          </span>
                        </div>
                        <div>
                          <Input 
                            value={curr.conditions} 
                            onChange={e => updateCurrency(idx, "conditions", e.target.value)} 
                            placeholder={lang === "es" ? "Ej. Precio Base Estándar, Según Incoterm..." : "E.g. Standard Base Price..."}
                            className="h-9 text-[12.5px]" 
                          />
                        </div>
                        {currencies.length > 1 ? (
                          <Button variant="ghost" size="sm" onClick={() => removeCurrency(idx)} className="h-8 w-8 p-0 text-danger hover:bg-danger/10">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        ) : <div className="w-8" />}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Section 2: Recargos Técnicos e Indexados (Surcharges) */}
                <div className="space-y-3 pt-2 border-t border-border/60">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label className="text-[14px] font-bold text-foreground flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-amber-600" />
                        {t("steel.contracts.details.surcharges.title") || (lang === "es" ? "Recargos Técnicos e Indexados (Surcharges)" : "Technical & Market Surcharges")}
                      </Label>
                      <p className="text-[12px] text-muted-foreground">
                        {lang === "es"
                          ? "Recargos opcionales por espesor, ancho, peso, grado de calidad, metal base, aleación o modelo de torre."
                          : "Optional surcharges for thickness, width, weight, grade, base metal, alloy or tower models."}
                      </p>
                    </div>
                    <AddSurchargeDialog 
                      onAdd={s => setSurcharges(prev => [...prev, s])} 
                      contractCurrency={contractCurrency} 
                      availableFullTowers={availableFullTowers} 
                    />
                  </div>

                  {surcharges.length > 0 ? (
                    <div className="border border-border rounded-xl overflow-hidden bg-background shadow-xs">
                      <table className="w-full text-[12.5px]">
                        <thead className="bg-muted/40">
                          <tr className="text-left text-[10.5px] uppercase tracking-wider text-muted-foreground border-b border-border">
                            <th className="px-3.5 py-2 font-semibold">{t("steel.contracts.details.surcharges.type") || "Tipo"}</th>
                            <th className="px-3.5 py-2 font-semibold">{t("steel.contracts.details.surcharges.description") || "Descripción"}</th>
                            <th className="px-3.5 py-2 font-semibold text-right">{t("steel.contracts.details.surcharges.value") || "Valor"}</th>
                            <th className="px-3.5 py-2 font-semibold">{t("steel.contracts.details.surcharges.index") || "Índice / Fuente"}</th>
                            <th className="px-2 py-2 w-8"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {surcharges.map((s, sIdx) => (
                            <tr key={s.id || sIdx} className="hover:bg-muted/5">
                              <td className="px-3.5 py-2.5">
                                <Badge variant="outline" className={`text-[10px] uppercase font-bold ${s.isIndexed ? "text-primary border-primary/30 bg-primary/5" : "text-amber-700 border-amber-300/50 bg-amber-50/60"}`}>
                                  {s.isIndexed ? (lang === "es" ? "Indexado" : "Indexed") : (lang === "es" ? "Fijo" : "Fixed")}
                                </Badge>
                              </td>
                              <td className="px-3.5 py-2.5 font-medium">{s.description}</td>
                              <td className="px-3.5 py-2.5 font-mono text-right font-semibold">
                                {s.isIndexed ? (s.formula || "Fórmula") : `+${s.amount} ${s.currency || contractCurrency}/t`}
                              </td>
                              <td className="px-3.5 py-2.5 text-muted-foreground text-[11px]">
                                {s.isIndexed ? `${s.indexSource || ""}` : "—"}
                              </td>
                              <td className="px-2 py-2.5 text-right">
                                <button 
                                  type="button" 
                                  onClick={() => setSurcharges(prev => prev.filter((_, idx) => idx !== sIdx))} 
                                  className="text-muted-foreground hover:text-danger p-1 rounded transition-colors"
                                  title={lang === "es" ? "Eliminar recargo" : "Remove surcharge"}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-dashed border-border/80 text-center bg-background/50">
                      <p className="text-[12px] text-muted-foreground italic">
                        {lang === "es" 
                          ? "Sin recargos técnicos configurados (opcional). Haz clic en '+ Añadir Recargo' si el contrato incluye recargos específicos." 
                          : "No surcharges configured (optional). Click '+ Add Surcharge' if this contract includes specific surcharges."}
                      </p>
                    </div>
                  )}
                </div>
                </div>
                )}

                {/* Tower Batch Size Surcharges Card */}
                <div className="rounded-xl border border-border bg-background p-5 space-y-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
                    <div className="flex items-center gap-2">
                      <Factory className="w-4 h-4 text-primary" />
                      <h4 className="text-[14px] font-bold text-foreground">
                        {t("steel.contracts.batch.calloutTitle" as never)}
                      </h4>
                      <Badge variant="outline" className="text-[10.5px] font-semibold bg-primary/5 text-primary border-primary/20">
                        {lang === "es" ? `Aplicado a la chapa (${contractCurrency}/ton)` : `Applied to plate steel (${contractCurrency}/ton)`}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[
                      { key: "tower1" as const, label: lang === "es" ? "1 Torre" : "1 Tower", defaultVal: 80 },
                      { key: "tower2" as const, label: lang === "es" ? "2 Torres" : "2 Towers", defaultVal: 50 },
                      { key: "tower3" as const, label: lang === "es" ? "3 Torres" : "3 Towers", defaultVal: 30 },
                      { key: "tower4" as const, label: lang === "es" ? "4 Torres" : "4 Towers", defaultVal: 15 },
                      { key: "towerOver4" as const, label: lang === "es" ? "> 4 Torres" : "> 4 Towers", defaultVal: 0 },
                    ].map(tier => {
                      const currentVal = towerBatchSurcharges[tier.key];
                      return (
                        <div
                          key={tier.key}
                          className="p-3 rounded-xl border border-border/80 bg-background hover:border-primary/40 transition-colors flex flex-col gap-2 shadow-2xs"
                        >
                          <span className="text-[13px] font-bold text-foreground">{tier.label}</span>
                          <div className="relative">
                            <Input
                              type="number"
                              step="any"
                              min="0"
                              value={currentVal}
                              onChange={e => {
                                const val = parseFloat(e.target.value) || 0;
                                setTowerBatchSurcharges(prev => ({ ...prev, [tier.key]: val }));
                              }}
                              className="h-8.5 text-[13px] font-bold pr-16 text-right bg-muted/10 border-border/80"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-muted-foreground pointer-events-none">
                              +{contractCurrency}/ton
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            </TabsContent>

            <TabsContent value="logistics" className="m-0 space-y-6">
              <div className="grid grid-cols-2 gap-6 bg-muted/5 p-5 rounded-xl border border-border/80">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.logistics.incotermGeneral")} {isGlobalIncoterm && <span className="text-danger">*</span>}</Label>
                    <div className="flex items-center space-x-2">
                      <Checkbox id="global-incoterm" checked={isGlobalIncoterm} onCheckedChange={(checked) => setIsGlobalIncoterm(checked as boolean)} />
                      <label htmlFor="global-incoterm" className="text-[12px] font-medium leading-none cursor-pointer">{t("steel.contracts.new.logistics.defineGlobally")}</label>
                    </div>
                  </div>
                  {isGlobalIncoterm ? (
                    <select value={incoterm} onChange={e => setIncoterm(e.target.value)} className="h-10 rounded-md border border-border bg-background px-3 text-[13px]">
                      <option value="">Seleccionar...</option>
                      {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  ) : (
                    <div className="h-10 flex items-center px-4 border border-dashed border-muted-foreground/30 bg-background rounded-md text-[13px] text-muted-foreground">{t("steel.contracts.new.logistics.definedIndividually")}</div>
                  )}
                </div>
                
                <div className="grid gap-2">
                  <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.logistics.quotas")}</Label>
                  <div className="flex items-center space-x-2 h-10">
                    <Checkbox id="hasQuotas" checked={hasQuotas} onCheckedChange={(checked) => setHasQuotas(checked as boolean)} />
                    <label htmlFor="hasQuotas" className="text-[13px] font-medium leading-none cursor-pointer">
                      {t("steel.contracts.new.logistics.enableQuotas")}
                    </label>
                  </div>
                </div>
              </div>
              
              {hasQuotas && (
                <div className="bg-muted/5 p-5 rounded-xl border border-border/80 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.logistics.monthlyQuotasTitle")}</Label>
                    <Button type="button" variant="outline" onClick={addQuota} className="h-8 text-[12px] px-4 bg-background">
                      <Plus className="w-3.5 h-3.5 mr-1.5" /> {t("steel.contracts.new.logistics.addMonth")}
                    </Button>
                  </div>
                  {monthlyQuotas.map((quota, idx) => (
                    <div key={idx} className="grid grid-cols-[200px_140px_1fr_auto] gap-3 items-center mb-3">
                      <Input type="month" value={quota.month} onChange={e => updateQuota(idx, "month", e.target.value)} className="h-10 text-[13px] bg-background" />
                      <select
                        value={quota.regionScope || "Global"}
                        onChange={e => updateQuota(idx, "regionScope", e.target.value)}
                        className="h-10 rounded-md border border-border bg-background px-2 text-[13px]"
                      >
                        <option value="Global">Global</option>
                        {Object.keys(allowedManufacturersMap).map(r => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                      <div className="relative">
                        <Label className="absolute -top-2 left-3 bg-background px-1 text-[10px] text-muted-foreground uppercase font-bold tracking-wide">{t("steel.contracts.new.logistics.maxTonnage")}</Label>
                        <Input type="number" min="0" value={quota.maxTonnage} onChange={e => updateQuota(idx, "maxTonnage", e.target.value)} className="h-10 text-[13px] bg-background" />
                      </div>
                      <Button variant="ghost" onClick={() => removeQuota(idx)} className="h-10 w-10 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  ))}
                  {monthlyQuotas.length === 0 && (
                    <p className="text-[13px] text-muted-foreground italic mt-2">{t("steel.contracts.new.logistics.quotasEmpty")}</p>
                  )}
                </div>
              )}

              <div>
                <Label className="text-[14px] font-bold text-foreground block mb-4">{t("steel.contracts.new.logistics.allowedManufacturers")} <span className="text-danger">*</span></Label>
                <div className="space-y-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full h-10 justify-start px-4 text-[13px] font-medium shadow-sm bg-muted/10 border-border">
                          <Plus className="w-4 h-4 mr-2" /> {t("steel.contracts.new.addRegion")}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-[400px]">
                        {Object.keys(REGIONS).filter(r => !allowedManufacturersMap[r]).map(r => (
                          <DropdownMenuItem key={r} onClick={() => addRegion(r)} className="cursor-pointer text-[13px]">
                            {r}
                          </DropdownMenuItem>
                        ))}
                        {Object.keys(REGIONS).filter(r => !allowedManufacturersMap[r]).length === 0 && (
                          <DropdownMenuItem disabled className="text-[13px]">{t("steel.contracts.regions.empty")}</DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  {Object.entries(allowedManufacturersMap).map(([r, manufacturers]) => {
                    const draft = manufacturerDrafts[r] || { id: "", incoterm: "", freightCost: "", moq: "", transitTime: "", paymentTerms: "" };
                    const regionManufacturers = manufacturersDb.filter(m => m.region === r);
                    return (
                    <div key={r} className="p-5 bg-muted/5 rounded-xl border border-border/80 shadow-sm">
                      <div className="flex justify-between items-center mb-4">
                        <span className="text-[14px] font-bold text-foreground flex items-center gap-2"><MapPin className="w-4 h-4" /> {r}</span>
                        <button onClick={() => removeRegion(r)} className="text-[12px] text-danger font-semibold hover:underline flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> {t("common.delete")}</button>
                      </div>
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center gap-3 flex-wrap bg-background p-3 rounded-lg border border-border/50">
                          <select 
                            value={draft.id} 
                            onChange={e => {
                              const mId = e.target.value;
                              updateManufacturerDraft(r, "id", mId);
                              if (mId && !draft.paymentTerms) {
                                updateManufacturerDraft(r, "paymentTerms", "60 days");
                              }
                            }} 
                            className="h-10 rounded-md border border-border bg-muted/5 px-3 text-[13px] min-w-[220px]"
                          >
                            <option value="">Add Tower Manufacturer</option>
                            {regionManufacturers.filter(m => !manufacturers.some(x => x.id === m.id)).map(m => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}
                          </select>
                          <Input type="number" min="0" value={draft.moq} onChange={e => updateManufacturerDraft(r, "moq", e.target.value)} placeholder="MOQ (tons)" className="h-10 text-[13px] w-[130px]" />
                          <Input type="number" min="0" value={draft.transitTime} onChange={e => updateManufacturerDraft(r, "transitTime", e.target.value)} placeholder="Transit (weeks)" className="h-10 text-[13px] w-[130px]" />
                          {!isGlobalIncoterm && (
                      <select value={draft.incoterm} onChange={e => updateManufacturerDraft(r, "incoterm", e.target.value)} onKeyDown={e => e.key === 'Enter' && addManufacturer(r)} className="h-10 rounded-md border border-border bg-muted/5 px-3 text-[13px] w-[110px]">
                              <option value="">Incoterm</option>
                              {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                            </select>
                          )}
                          <Input 
                            type="number" 
                            min="0" 
                            value={draft.freightCost} 
                            onChange={e => updateManufacturerDraft(r, "freightCost", e.target.value)} 
                            onKeyDown={e => e.key === 'Enter' && addManufacturer(r)} 
                            placeholder={t("steel.contracts.new.logistics.costPlaceholder")} 
                            className="h-10 text-[13px] w-[110px]" 
                          />
                          {(() => {
                            const isCustomPt =
                              draft.paymentTerms === "Custom..." ||
                              (Boolean(draft.paymentTerms) && !PAYMENT_TERMS.includes(draft.paymentTerms));
                            return (
                              <>
                                <select
                                  value={isCustomPt ? "Custom..." : draft.paymentTerms}
                                  onChange={e => updateManufacturerDraft(r, "paymentTerms", e.target.value)}
                                  className="h-10 rounded-md border border-border bg-background px-3 text-[13px] w-[160px]"
                                >
                                  <option value="">Payment Term *</option>
                                  {PAYMENT_TERMS.map(pt => <option key={pt} value={pt}>{pt}</option>)}
                                </select>
                                {isCustomPt && (
                                  <Input
                                    value={draft.paymentTerms === "Custom..." ? "" : draft.paymentTerms}
                                    onChange={e => updateManufacturerDraft(r, "paymentTerms", e.target.value || "Custom...")}
                                    onKeyDown={e => e.key === 'Enter' && draft.id && draft.paymentTerms && draft.paymentTerms !== "Custom..." && addManufacturer(r)}
                                    placeholder="Custom payment term..."
                                    className="h-10 text-[13px] w-[170px]"
                                  />
                                )}
                                <Button
                                  variant="secondary"
                                  type="button"
                                  onClick={() => addManufacturer(r)}
                                  disabled={!draft.id || !draft.paymentTerms || draft.paymentTerms === "Custom..."}
                                  className="h-10 px-5 text-[13px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 ml-auto shadow-sm"
                                >
                                  {t("common.add" as any) || "Add"}
                                </Button>
                              </>
                            );
                          })()}
                        </div>
                        {manufacturers.length > 0 && (
                          <div className="mt-4 flex flex-col gap-2">
                            {manufacturers.map(m => {
                              const tm = manufacturersDb.find(x => x.id === m.id);
                              return (
                              <div key={m.id} className="flex items-center justify-between p-3 bg-background border border-border/60 rounded-lg shadow-sm">
                                <div className="flex items-center gap-5">
                                  <div className="flex items-center gap-2">
                                    <Factory className="w-4 h-4 text-primary" />
                                    <span className="font-semibold text-[13px]">{tm?.name}</span>
                                  </div>
                                  <div className="flex items-center gap-2 border-l border-border pl-5">
                                    <Badge variant="secondary" className="font-bold text-[11px] h-6 px-2">{m.paymentTerms}</Badge>
                                  </div>
                                  <div className="flex items-center gap-2 border-l border-border pl-5">
                                    {(!isGlobalIncoterm && m.incoterm) && <Badge variant="secondary" className="font-bold text-[11px] h-6 px-2">{m.incoterm}</Badge>}
                                    {m.freightCost && <span className="text-muted-foreground font-semibold">{m.freightCost} €/t</span>}
                                  </div>
                                </div>
                                <div className="flex items-center gap-5">
                                  {(m.moq || m.transitTime) && (
                                    <div className="flex items-center gap-4 border-l border-border pl-5">
                                      {m.moq && <span className="text-muted-foreground"><span className="text-foreground/70 font-semibold">MOQ:</span> {m.moq} tons</span>}
                                      {m.transitTime && <span className="text-muted-foreground"><span className="text-foreground/70 font-semibold">Transit:</span> {m.transitTime} weeks</span>}
                                    </div>
                                  )}
                                  <button onClick={() => removeManufacturer(r, m.id)} className="text-danger ml-3 p-1.5 hover:bg-danger/10 rounded-md transition-colors"><Trash2 className="w-4 h-4" /></button>
                                </div>
                              </div>
                            )})}
                          </div>
                        )}
                      </div>
                    </div>
                  )})}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="technical" className="m-0 space-y-8">
              <div className="bg-muted/5 p-5 rounded-xl border border-border/80 shadow-sm">
                <Label className="text-[14px] font-bold text-foreground mb-5 block">{t("steel.contracts.new.plateConds")}</Label>
                
                <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                  <div className="grid gap-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.minThick")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="500" value={minThick} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMinThick(e.target.value); }} placeholder={t("steel.contracts.new.tech.minThick.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.maxThick")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="500" value={maxThick} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxThick(e.target.value); }} placeholder={t("steel.contracts.new.tech.maxThick.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.maxWidth")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="5000" value={maxWidth} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxWidth(e.target.value); }} placeholder={t("steel.contracts.new.tech.maxWidth.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.maxLength")} <span className="text-danger">*</span></Label>
                    <Input type="number" min="0" max="30000" value={maxLength} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxLength(e.target.value); }} placeholder={t("steel.contracts.new.tech.maxLength.placeholder")} className="h-10 text-[13px]" />
                  </div>
                  <div className="grid gap-2 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.maxWeight")}</Label>
                    <Input type="number" step="any" min="0" max="100" value={maxWeight} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxWeight(e.target.value); }} placeholder={t("steel.contracts.new.tech.maxWeight.placeholder")} className="h-10 text-[13px]" />
                  </div>
                </div>
              </div>

              <div className="grid gap-2">
                <Label className="text-[14px] font-bold text-foreground mb-2 block">{t("steel.contracts.new.steelGrades")} <span className="text-danger">*</span></Label>
                <div className="flex flex-wrap gap-2 items-center bg-background p-4 rounded-xl border border-border shadow-sm min-h-[60px]">
                  {steelGrades.map(g => (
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
                    onBlur={commitNewGrade}
                    placeholder={steelGrades.length === 0 ? t("steel.contracts.new.addGrade") : t("steel.contracts.new.addGradeMore")}
                    className="h-9 w-[180px] text-[13px] px-2 py-0 border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                  />
                </div>
              </div>

              <div className="pt-2">
                <Label className="text-[14px] font-bold text-foreground mb-3 block">{t("steel.contracts.new.notes")}</Label>
                <textarea maxLength={1000} value={additionalConditions} onChange={e => setAdditionalConditions(e.target.value)} placeholder={t("steel.contracts.new.notesPlaceholder")} className="w-full h-28 p-4 rounded-xl border border-border bg-background resize-none text-[13px] shadow-sm leading-relaxed" />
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
              if (supplier || volume || validFrom) {
                if (window.confirm(t("common.confirmCancel" as any) || "Are you sure you want to cancel? Unsaved changes will be lost.")) {
                  setOpen(false);
                }
              } else {
                setOpen(false);
              }
            }
          }} disabled={isSaving} className="h-10 px-6 text-[13px] font-medium text-muted-foreground hover:text-foreground">
            {activeStep > 0 ? "Back" : t("common.cancel")}
          </Button>
          
          {activeStep < steps.length - 1 ? (
            <Button onClick={() => setActiveStep(activeStep + 1)} className="h-10 px-8 text-[13px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
              Next Step
            </Button>
          ) : (
            <Button onClick={handleSave} className="h-10 px-8 text-[13px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm gap-2" disabled={isSaving}>
              <Check className="w-4 h-4" /> {isSaving ? "Guardando..." : t("steel.contracts.new.save")}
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
        <button className="h-10 flex items-center justify-between min-w-[140px] gap-2 rounded-xl border border-border/60 bg-white shadow-sm px-4 text-[13px] font-medium text-foreground hover:bg-muted/10 hover:border-border transition-all focus:ring-1 focus:ring-primary/30 outline-none cursor-pointer">
          <span className="truncate">
            {selected.length === 0 ? title : <span className="text-primary font-semibold">{title} ({selected.length})</span>}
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
  const { t, lang } = useI18n();
  const router = useRouter();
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

  useEffect(() => {
    setContracts(loadedContracts as unknown as Contract[]);
  }, [loadedContracts]);

  const years = useMemo(() => [...new Set(contracts.map(c => c.year))].sort((a, b) => b - a), [contracts]);

  const updateStatus = async (id: string, newStatus: Contract["status"]) => {
    setContracts(prev => prev.map(c => c.id === id ? { ...c, status: newStatus } : c));
    try {
      await updateSteelContractStatus({ data: { id, status: newStatus } });
      await router.invalidate();
      toast.success(lang === "es" ? "Estado actualizado correctamente" : "Status updated successfully");
    } catch (err: any) {
      console.error("Error updating contract status:", err);
      toast.error((lang === "es" ? "Error al actualizar estado: " : "Error updating status: ") + (err?.message || "Error"));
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
    
    const cloned: any = {
      ...original,
      id: crypto.randomUUID(),
      contractName: `${cleanSupplier}-${year}-${sequenceNum}`,
      year,
      status: "draft" as "draft",
      consumedVolumeT: 0,
      consumedVolumeSets: 0,
      consumedVolumeKg: 0,
    };

    // Replace empty strings with null for DB compatibility (dates, etc)
    Object.keys(cloned).forEach(key => {
      if (cloned[key] === "") cloned[key] = null;
    });

    try {
      const toastId = toast.loading("Duplicando contrato...");
      const res = await createSteelContract({ data: cloned });
      cloned.id = res.id;
      setContracts([cloned, ...contracts]);
      await router.invalidate();
      toast.success("Contrato duplicado correctamente", { id: toastId });
    } catch (err: any) {
      toast.error(err.message || "Error al duplicar el contrato");
    }
  };

  const deleteContract = async (id: string, name: string) => {
    const confirmMsg = lang === "es"
      ? `¿Estás seguro de que deseas eliminar permanentemente el contrato "${name}"? Esta acción no se puede deshacer.`
      : `Are you sure you want to permanently delete contract "${name}"? This action cannot be undone.`;
    if (!window.confirm(confirmMsg)) return;

    const toastId = toast.loading(lang === "es" ? "Eliminando contrato..." : "Deleting contract...");
    try {
      await deleteSteelContract({ data: { id } });
      setContracts(prev => prev.filter(c => c.id !== id));
      await router.invalidate();
      toast.success(lang === "es" ? "Contrato eliminado correctamente" : "Contract deleted successfully", { id: toastId });
    } catch (err: any) {
      console.error("Error deleting contract:", err);
      toast.error((lang === "es" ? "Error al eliminar el contrato: " : "Error deleting contract: ") + (err?.message || "Error"), { id: toastId });
    }
  };

  const filtered = useMemo(() => {
    return contracts.filter(c => {
      const search = q.trim().toLowerCase();
      const effStatus = getEffectiveStatus(c);
      if (search && !c.supplierName.toLowerCase().includes(search) && !c.id.toLowerCase().includes(search) && !c.supplierCountry.toLowerCase().includes(search)) return false;
      if (filterStatuses.length > 0 && !filterStatuses.includes(effStatus)) return false;
      if (filterYears.length > 0 && !filterYears.includes(c.year.toString())) return false;
      if (filterRegions.length > 0 && !c.allowedManufacturers.some(m => {
        const tm = manufacturers.find(x => x.id === m.manufacturerId);
        return tm && filterRegions.includes(tm.region);
      })) return false;
      return true;
    });
  }, [q, contracts, filterStatuses, filterYears, filterRegions]);

  const hasFilters = filterStatuses.length > 0 || filterYears.length > 0 || filterRegions.length > 0;

  const activeCount = contracts.filter(c => c.status === "active").length;
  const totalVolume = contracts.filter(c => c.status === "active").reduce((acc, c) => acc + c.targetVolumeT, 0);
  const totalConsumed = contracts.filter(c => c.status === "active").reduce((acc, c) => acc + c.consumedVolumeT + (c.allocatedVolumeT || 0), 0);

  const statusColor: Record<string, string> = {
    active: "bg-success/10 text-success border-success/30",
    expired: "bg-muted text-muted-foreground",
    negotiating: "bg-warning/10 text-warning border-warning/30",
    draft: "bg-info/10 text-info border-info/30",
    consumed: "bg-destructive/10 text-destructive border-destructive/30",
    inactive: "bg-secondary/20 text-secondary-foreground border-secondary/30",
  };

  return (
    <PageShell
      title={t("steel.contracts.title")}
      subtitle={t("steel.contracts.subtitle")}
      actions={<NewContractDialog onAdd={(c) => { setContracts([c, ...contracts]); router.invalidate(); }} contracts={contracts} manufacturersDb={manufacturers} suppliersDb={suppliersList} projects={projects} />}
    >
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Card className="p-5 border border-border/70 shadow-xs rounded-xl bg-card transition-all hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">{t("steel.contracts.kpi.active")}</span>
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline">
            <span className="text-2xl font-bold text-foreground">{activeCount}</span>
          </div>
        </Card>
        <Card className="p-5 border border-emerald-500/20 shadow-xs rounded-xl bg-gradient-to-br from-emerald-500/5 to-card transition-all hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">{t("steel.contracts.kpi.available")}</span>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Check className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline">
            <span className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {new Intl.NumberFormat("en-US").format(totalVolume - totalConsumed)}
            </span>
            <span className="text-[12px] font-semibold text-emerald-700/70 dark:text-emerald-400/70 ml-1.5">tons</span>
          </div>
        </Card>
        <Card className="p-5 border border-border/70 shadow-xs rounded-xl bg-card transition-all hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">{t("steel.contracts.kpi.volume")}</span>
            <div className="p-2 rounded-lg bg-muted text-muted-foreground">
              <Factory className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline">
            <span className="text-2xl font-bold text-foreground">
              {new Intl.NumberFormat("en-US").format(totalVolume)}
            </span>
            <span className="text-[12px] font-semibold text-muted-foreground ml-1.5">tons</span>
          </div>
        </Card>
        <Card className="p-5 border border-border/70 shadow-xs rounded-xl bg-card transition-all hover:shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">{t("steel.contracts.kpi.consumed")}</span>
            <div className="p-2 rounded-lg bg-muted text-muted-foreground">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline">
            <span className="text-2xl font-bold text-foreground">
              {new Intl.NumberFormat("en-US").format(totalConsumed)}
            </span>
            <span className="text-[12px] font-semibold text-muted-foreground ml-1.5">tons</span>
          </div>
        </Card>
      </div>

      <Card className="p-0 border border-border/70 rounded-xl shadow-xs bg-card overflow-hidden">
        {/* Toolbar */}
        <div className="px-6 py-4 border-b border-border/60 flex flex-wrap items-center gap-4">
          <div className="relative w-[300px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("steel.contracts.search.placeholder")} className="pl-10 h-9 text-[13px] bg-background border border-border/60 shadow-xs focus-visible:ring-1 focus-visible:ring-primary/30 rounded-lg hover:border-border transition-all" />
          </div>

          <div className="h-6 w-px bg-border/60 mx-1 hidden sm:block"></div>

          <div className="flex flex-wrap items-center gap-2">
            {hasFilters ? (
              <button 
                onClick={() => {
                  setFilterStatuses([]);
                  setFilterYears([]);
                  setFilterRegions([]);
                }}
                className="h-8.5 flex items-center justify-center rounded-lg border-0 bg-destructive/10 px-3 text-[12.5px] font-medium text-destructive hover:bg-destructive/20 focus:ring-1 focus:ring-destructive/30 outline-none cursor-pointer transition-colors mr-1"
                title="Limpiar filtros"
              >
                <FilterX className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Filter className="h-3.5 w-3.5 text-muted-foreground mr-1" />
            )}
            <MultiSelectFilter 
              title={t("steel.contracts.filter.status")}
              options={[
                { label: t("steel.contracts.status.active"), value: "active" },
                { label: t("steel.contracts.status.negotiating"), value: "negotiating" },
                { label: t("steel.contracts.status.draft"), value: "draft" },
                { label: t("steel.contracts.status.expired"), value: "expired" },
                { label: t("steel.contracts.status.consumed"), value: "consumed" },
                { label: t("steel.contracts.status.inactive"), value: "inactive" },
              ]}
              selected={filterStatuses}
              onChange={setFilterStatuses}
            />
            <MultiSelectFilter 
              title={t("steel.contracts.filter.year")}
              options={years.map(y => ({ label: y.toString(), value: y.toString() }))}
              selected={filterYears}
              onChange={setFilterYears}
            />
            <MultiSelectFilter 
              title={t("steel.contracts.filter.region")}
              options={Object.keys(REGIONS).map(r => ({ label: r, value: r }))}
              selected={filterRegions}
              onChange={setFilterRegions}
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/30 border-b border-border/60">
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-6 py-3.5 font-semibold">{t("steel.contracts.table.contract")} & {t("steel.contracts.table.supplier")}</th>
                <th className="px-4 py-3.5 font-semibold w-24">{t("steel.contracts.table.status")}</th>
                <th className="px-4 py-3.5 font-semibold">{t("steel.contracts.table.volume")}</th>
                <th className="px-4 py-3.5 font-semibold">{t("steel.contracts.table.destination")}</th>
                <th className="px-4 py-3.5 font-semibold" title={t("steel.contracts.table.validityTooltip" as never)}>
                  <div className="flex items-center gap-1 cursor-help">
                    <span>{t("steel.contracts.table.validity")}</span>
                  </div>
                </th>
                <th className="px-6 py-3.5 w-20 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.map((c) => {
                const reg = Object.keys(REGIONS).find(r => REGIONS[r].includes(c.supplierCountry));
                const incotermText = c.incoterm || t("steel.contracts.table.multiple");
                return (
                  <tr 
                    key={c.id} 
                    onClick={() => navigate({ to: '/steel/contracts/$id', params: { id: c.id } })}
                    className="hover:bg-muted/10 transition-colors group cursor-pointer"
                  >
                    <td className="px-6 py-3.5 align-middle">
                      <div className="font-semibold text-foreground text-[13.5px] group-hover:text-primary transition-colors tracking-tight">
                        {c.contractName || c.id}
                      </div>
                      <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground mt-0.5">
                        <span className="font-medium text-foreground/80">{c.supplierName}</span>
                        <span className="text-muted-foreground/40">·</span>
                        <Globe2 className="h-3 w-3 opacity-70 shrink-0" />
                        <span>{COUNTRY_NAMES[c.supplierCountry] || c.supplierCountry}</span>
                        {reg && <span className="text-muted-foreground/70 text-[11px]">({reg})</span>}
                        <span className="text-muted-foreground/40">·</span>
                        <span className="text-[11px] font-medium text-muted-foreground/80">{incotermText}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger className="outline-none">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide cursor-pointer hover:opacity-80 transition-opacity ${statusColor[getEffectiveStatus(c)] || ""}`}>
                            {t(`steel.contracts.status.${getEffectiveStatus(c)}` as any)}
                          </span>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "draft")}>
                            <span className="text-info font-medium">{t("steel.contracts.status.draft")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "negotiating")}>
                            <span className="text-warning font-medium">{t("steel.contracts.status.negotiating")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "active")}>
                            <span className="text-success font-medium">{t("steel.contracts.status.active")}</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => updateStatus(c.id, "expired")}>
                            <span className="text-muted-foreground font-medium">{t("steel.contracts.status.expired")}</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="w-[260px]">
                        <ContractBar contract={c} projects={projects} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <div className="flex flex-wrap gap-1.5 max-w-[220px]">
                        {c.allowedManufacturers.slice(0, 3).map(m => {
                          const tm = manufacturers.find(x => x.id === m.manufacturerId);
                          return (
                            <Badge key={m.manufacturerId} variant="secondary" className="font-medium bg-muted/40 text-foreground border-border/50 text-[10.5px] px-2 h-5 flex items-center gap-1 hover:bg-muted/60 transition-colors max-w-[180px] truncate">
                              <Factory className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                              <span className="truncate">{tm ? tm.name : m.manufacturerId}</span>
                            </Badge>
                          );
                        })}
                        {c.allowedManufacturers.length > 3 && (
                          <Badge variant="secondary" className="font-medium bg-muted/40 text-foreground border-border/50 text-[10.5px] px-2 h-5 flex items-center gap-1 hover:bg-muted/60 transition-colors">
                            +{c.allowedManufacturers.length - 3}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle text-muted-foreground text-[12px] font-medium whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" /> 
                        {c.validUntil.includes('/') ? `${c.validUntil.split('/')[0]}/${c.validUntil.split('/')[1]}/${c.validUntil.split('/')[2]?.slice(-2) || ''}` : `${c.validUntil.split('-')[2]}/${c.validUntil.split('-')[1]}/${c.validUntil.split('-')[0]?.slice(-2) || ''}`}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 align-middle text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          onClick={() => cloneContract(c.id)}
                          variant="outline"
                          size="sm"
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/20 transition-all shadow-2xs rounded-lg bg-background"
                          title={lang === "es" ? "Duplicar Contrato" : "Duplicate Contract"}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          onClick={() => deleteContract(c.id, c.contractName || c.id)}
                          variant="outline"
                          size="sm"
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-danger hover:bg-danger/10 hover:border-danger/30 transition-all shadow-2xs rounded-lg bg-background"
                          title={lang === "es" ? "Eliminar Contrato" : "Delete Contract"}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-danger" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">{t("steel.contracts.table.empty")}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        </Card>
      </PageShell>
    );
  }
