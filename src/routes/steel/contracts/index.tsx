import { useState, useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Globe2, Euro, DollarSign, Filter, Calendar, ChevronDown, FilterX, Check, ChevronsUpDown, Factory, MapPin, Trash2, Copy, Coins, Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { REGIONS, COUNTRY_NAMES } from "@/lib/constants";
import { getEffectiveStatus, type Contract, type MonthlyQuota, type TowerBatchSurcharges, NORDEX_TOWER_MODELS } from "@/lib/types";
import { getMasterScheduleProjects } from "@/functions/projects";
import { type Project } from "@/lib/types";
import { useI18n } from "@/lib/i18n";


import { getSteelContracts, createSteelContract } from "@/functions/steel-contracts";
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
    .filter(p => p.contractAssignments.some(a => a.contractId === contract.id))
    .filter(p => ["cao", "pre_release", "pre_approved"].includes(p.status))
    .reduce((sum, p) => {
      const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
      return sum + (assignment?.tonnageAssigned || 0);
    }, 0);
  const total = contract.targetVolumeT;
  const remaining = Math.max(total - consumed - pending, 0);

  const pctConsumed = (consumed / total) * 100;
  const pctPending = (pending / total) * 100;
  const pctRemaining = (remaining / total) * 100;

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v));

  return (
    <div className="w-full min-w-[250px] max-w-[280px]">
      <div className="flex justify-between items-end mb-1.5 px-0.5">
        <span className="text-[12.5px] font-semibold text-foreground">{fmt(total)}t <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider ml-0.5">Total</span></span>
        <span className="text-[11px] font-medium text-success bg-success/10 px-1.5 py-0.5 rounded-md">{Math.round(pctConsumed)}% {t("steel.contracts.legend.consumed")}</span>
      </div>
      <div className="h-2.5 w-full bg-muted/20 overflow-hidden rounded-full flex shadow-inner">
        <div className="h-full bg-success transition-all duration-500" style={{ width: `${pctConsumed}%` }} title={`${t("steel.contracts.tooltip.consumed")}: ${fmt(consumed)}t`} />
        <div className="h-full bg-warning transition-all duration-500" style={{ width: `${pctPending}%` }} title={`${t("steel.contracts.tooltip.pending")}: ${fmt(pending)}t`} />
      </div>
      <div className="flex gap-4 text-[11px] mt-2 text-muted-foreground font-medium px-0.5">
        <span className="flex items-center gap-1.5" title={t("steel.contracts.tooltip.consumed")}><span className="h-2 w-2 rounded-full bg-success shadow-sm" />{fmt(consumed)}t</span>
        {pending > 0 && <span className="flex items-center gap-1.5" title={t("steel.contracts.tooltip.pending")}><span className="h-2 w-2 rounded-full bg-warning shadow-sm" />{fmt(pending)}t</span>}
        <span className="flex items-center gap-1.5 ml-auto" title={t("steel.contracts.tooltip.remaining")}><span className="h-2 w-2 rounded-full bg-muted-foreground/20 shadow-sm" />{fmt(remaining)}t</span>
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

const AVAILABLE_STEEL_GRADES = ["S355M", "S355ML", "S420M", "S460M", "S500M", "S355J2+N", "S355NL"];
const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];
const PAYMENT_TERMS = ["Net 30 days", "Net 45 days", "Net 60 days", "EOM + 30 days", "EOM + 45 days", "EOM + 60 days", "120 Days after arrival", "Advance Payment", "LC at sight"];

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
  const [productionTime, setProductionTime] = useState("");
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
  const [incoterm, setIncoterm] = useState("");
  const [isGlobalIncoterm, setIsGlobalIncoterm] = useState(true);
  const [minThick, setMinThick] = useState("");
  const [maxThick, setMaxThick] = useState("");
  const [maxWidth, setMaxWidth] = useState("");
  const [maxLength, setMaxLength] = useState("");
  const [maxWeight, setMaxWeight] = useState("");
  const [steelGrades, setSteelGrades] = useState<string[]>([]);
  const [newGradeInput, setNewGradeInput] = useState("");
  const [contractCurrency, setContractCurrency] = useState("EUR");
  const [currencies, setCurrencies] = useState([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }]);
  const [towerBatchSurcharges, setTowerBatchSurcharges] = useState<TowerBatchSurcharges>({
    tower1: 80,
    tower2: 50,
    tower3: 30,
    tower4: 15,
    towerOver4: 0,
  });

  // Quotation Strategy (Europe: technical_plate vs Asia: tower_model)
  const [pricingStrategy, setPricingStrategy] = useState<"technical_plate" | "tower_model">("technical_plate");
  const [modelSurcharges, setModelSurcharges] = useState<Array<{ id: string; model: string; amount: string; notes?: string }>>([]);
  const [selectedFullTowerInput, setSelectedFullTowerInput] = useState("");
  const [newModelAmount, setNewModelAmount] = useState("");
  const [newModelNotes, setNewModelNotes] = useState("");

  // Multi-selection state for Full Tower models
  const [selectedTowerKeys, setSelectedTowerKeys] = useState<string[]>([]);
  const [towerSearchTerm, setTowerSearchTerm] = useState("");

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

  // Real-time filtered Full Towers by search term
  const filteredFullTowers = useMemo(() => {
    if (!towerSearchTerm.trim()) return availableFullTowers;
    const term = towerSearchTerm.toLowerCase().trim();
    return availableFullTowers.filter(ft => ft.toLowerCase().includes(term));
  }, [availableFullTowers, towerSearchTerm]);

  // Multi-selection operations
  const toggleTowerSelection = (model: string) => {
    setSelectedTowerKeys(prev =>
      prev.includes(model) ? prev.filter(m => m !== model) : [...prev, model]
    );
  };

  const selectAllFilteredTowers = () => {
    setSelectedTowerKeys(prev => {
      const combined = new Set([...prev, ...filteredFullTowers]);
      return Array.from(combined);
    });
  };

  const deselectAllTowers = () => {
    setSelectedTowerKeys([]);
  };

  const applyBatchModelSurcharges = (amountVal?: string, notesVal?: string) => {
    const cost = (amountVal !== undefined ? amountVal : newModelAmount).trim();
    const notes = (notesVal !== undefined ? notesVal : newModelNotes).trim();
    if (selectedTowerKeys.length === 0) {
      toast.warning(lang === "es" ? "Selecciona al menos una torre" : "Select at least one tower");
      return;
    }

    setModelSurcharges(prev => {
      const existingMap = new Map(prev.map(m => [m.model.toLowerCase(), m]));
      selectedTowerKeys.forEach(model => {
        const key = model.toLowerCase();
        if (existingMap.has(key)) {
          const item = existingMap.get(key)!;
          item.amount = cost || item.amount || "0";
          if (notes) item.notes = notes;
        } else {
          existingMap.set(key, {
            id: `MS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            model,
            amount: cost || "0",
            notes: notes || undefined
          });
        }
      });
      return Array.from(existingMap.values());
    });

    toast.success(
      lang === "es" 
        ? `${selectedTowerKeys.length} torres configuradas (+${cost || 0} ${contractCurrency}/t)` 
        : `${selectedTowerKeys.length} towers configured (+${cost || 0} ${contractCurrency}/t)`
    );
    setNewModelAmount("");
    setNewModelNotes("");
  };

  const clearAllModelSurcharges = () => {
    setModelSurcharges([]);
  };

  const addModelSurcharge = (modelName?: string, amountVal?: string, notesVal?: string) => {
    const targetModel = (modelName || selectedFullTowerInput).trim();
    if (!targetModel) return;
    if (modelSurcharges.some(m => m.model.toLowerCase() === targetModel.toLowerCase())) {
      toast.warning(lang === "es" ? "Este modelo ya ha sido añadido" : "This model has already been added");
      return;
    }
    setModelSurcharges(prev => [
      ...prev,
      {
        id: `MS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        model: targetModel,
        amount: amountVal !== undefined ? amountVal : (newModelAmount || "0"),
        notes: notesVal !== undefined ? notesVal : newModelNotes
      }
    ]);
    setSelectedFullTowerInput("");
    setNewModelAmount("");
    setNewModelNotes("");
  };

  const removeModelSurcharge = (id: string) => {
    setModelSurcharges(prev => prev.filter(m => m.id !== id));
  };

  const updateModelSurcharge = (id: string, field: "amount" | "notes", val: string) => {
    setModelSurcharges(prev => prev.map(m => m.id === id ? { ...m, [field]: val } : m));
  };

  const preloadDelta4000 = () => {
    const defaultDeltaModels = [
      { model: "N149/5.X - 125m - TS125", amount: "0", notes: "Modelo base de catálogo" },
      { model: "N163/5.X - 118m - TS118", amount: "45", notes: "Chapa basal pesada >5.5m" },
      { model: "N175/6.X - 112m - TS112", amount: "80", notes: "Plataforma Delta4000 pesada" },
    ];
    defaultDeltaModels.forEach(dm => {
      if (!modelSurcharges.some(m => m.model.toLowerCase() === dm.model.toLowerCase())) {
        addModelSurcharge(dm.model, dm.amount, dm.notes);
      }
    });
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
    setCurrencies(prev => prev.map(c => ({ ...c, currency: newCur })));
  };

  const addCurrency = () => {
    setCurrencies([...currencies, { currency: contractCurrency, basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }]);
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
    ? Boolean(currencies[0]?.basePrice)
    : Boolean(
        minThick &&
        maxThick &&
        maxWidth &&
        maxLength &&
        maxWeight &&
        steelGrades.length > 0 &&
        currencies.length > 0 &&
        currencies.every(c => c.basePrice && c.conditions && (isGlobalIncoterm || c.incoterm))
      );

  const isValid = Boolean(
    supplier.trim() && 
    country && 
    volume && 
    productionTime && 
    validFrom && 
    validUntil &&
    (!isGlobalIncoterm || incoterm) &&
    Object.values(allowedManufacturersMap).some(manufacturers => manufacturers.length > 0) &&
    isPricingValid
  );

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!isValid) {
      toast.error(t("steel.contracts.new.missingFieldsTitle"), {
        description: t("steel.contracts.new.missingFieldsDesc")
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
      currencies: currencies.map(c => ({
        type: c.type,
        currency: contractCurrency,
        basePrice: parseFloat(c.basePrice) || 0,
        conditions: c.conditions || "Precio base",
        incoterm: isGlobalIncoterm ? undefined : (c.incoterm || undefined)
      })),
      primaryCurrency: contractCurrency,
      validFrom: formatDateForSave(validFrom) || "2026-07-01",
      validUntil: formatDateForSave(validUntil) || "2027-06-30",
      productionTimeWeeks: parseInt(productionTime) || 4,
      orderCutOffDate: orderCutOff || undefined,
      ...(isGlobalIncoterm ? { globalIncoterm: incoterm || "FCA" } : {}),
      surcharges: pricingStrategy === "tower_model" ? [
        ...modelSurcharges.map(ms => ({
          id: `S-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: "tower_model",
          model: ms.model,
          amount: parseFloat(ms.amount) || 0,
          currency: contractCurrency,
          description: `Modelo ${ms.model}${ms.notes ? ` - ${ms.notes}` : ""}`,
          isIndexed: false
        }))
      ] : [],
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
        minThickness: parseInt(minThick) || 8,
        maxThickness: parseInt(maxThick) || 80,
        maxWidth: parseInt(maxWidth) || 4000,
        maxLength: parseInt(maxLength) || 16000,
        maxWeight: parseFloat(maxWeight) || 32,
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
      setContractCurrency("EUR"); setCurrencies([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }]);
      setTowerBatchSurcharges({ tower1: 80, tower2: 50, tower3: 30, tower4: 15, towerOver4: 0 });
      setHasQuotas(false); setMonthlyQuotas([]);
      setAllowedManufacturersMap({}); setAdditionalConditions(""); setProductionTime("4");
      setMinThick("8"); setMaxThick("80"); setMaxWidth("4000"); setMaxLength("16000"); setMaxWeight("32"); setSteelGrades([]); setNewGradeInput("");
    } catch (e: any) {
      console.error("Save Contract Error:", e);
      toast.error(e?.message || "Error al guardar el contrato en la base de datos.");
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
                      <Input type="text" placeholder="DD/MM/YYYY" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30 pl-3 pr-10" />
                      <Calendar className="w-4 h-4 text-muted-foreground absolute right-3 top-3" />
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
                      <Input type="text" placeholder="DD/MM/YYYY" value={validUntil} onChange={e => setValidUntil(e.target.value)} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30 pl-3 pr-10" />
                      <Calendar className="w-4 h-4 text-muted-foreground absolute right-3 top-3" />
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

                  <div className="flex items-center gap-2">
                    <select
                      value={contractCurrency}
                      onChange={e => handleContractCurrencyChange(e.target.value)}
                      className="h-9 min-w-[130px] rounded-lg border border-input bg-background px-3 text-[13px] font-bold shadow-2xs focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <option value="EUR">EUR (€/t)</option>
                      <option value="USD">USD ($/t)</option>
                      <option value="CNY">CNY (¥/t)</option>
                      <option value="INR">INR (₹/t)</option>
                      <option value="GBP">GBP (£/t)</option>
                    </select>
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
                            <span className="text-lg">🌍</span>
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
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="secondary" className="text-[10px]">Espesor &gt;40mm</Badge>
                        <Badge variant="secondary" className="text-[10px]">Grado S355ML</Badge>
                        <Badge variant="secondary" className="text-[10px]">Z-Testing</Badge>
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
                            <span className="text-lg">🏯</span>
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
                      <div className="flex flex-wrap gap-1">
                        <Badge variant="secondary" className="text-[10px]">Master Schedule</Badge>
                        <Badge variant="secondary" className="text-[10px]">Full Tower (N163...)</Badge>
                        <Badge variant="secondary" className="text-[10px]">Liquidado en Chapa</Badge>
                      </div>
                    </div>
                  </div>
                </div>

                {pricingStrategy === "tower_model" ? (
                  <div className="space-y-4">
                    {/* Base Price Single Input */}
                    <div className="p-4 rounded-xl border border-border bg-background shadow-xs space-y-2">
                      <Label className="text-[13px] font-bold text-foreground flex items-center gap-2">
                        <DollarSign className="w-4 h-4 text-primary" />
                        {t("steel.contracts.strategy.basePriceLabel" as never)} <span className="text-danger">*</span>
                      </Label>
                      <div className="flex items-center gap-3">
                        <div className="relative w-48">
                          <Input
                            type="number"
                            step="any"
                            value={currencies[0]?.basePrice || ""}
                            onChange={e => updateCurrency(0, "basePrice", e.target.value)}
                            placeholder="750"
                            className="h-10 text-[14px] font-bold pr-12 text-right"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted-foreground pointer-events-none">
                            {contractCurrency}/t
                          </span>
                        </div>
                        <span className="text-[12px] text-muted-foreground">
                          {lang === "es" ? "Precio de referencia para chapa estándar antes de recargos de modelo." : "Benchmark price for standard plate steel before model surcharges."}
                        </span>
                      </div>
                    </div>

                    {/* Dedicated Full Tower Surcharges Card with Multi-Select & Live Search */}
                    <div className="p-5 rounded-xl border border-border bg-background shadow-sm space-y-4">
                      {/* Card Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-base">🏯</span>
                            <h4 className="text-[14px] font-bold text-foreground">
                              {t("steel.contracts.strategy.tower.cardTitle" as never)}
                            </h4>
                            <Badge variant="outline" className="text-[10px] font-bold text-purple-700 bg-purple-50 border-purple-200">
                              Master Schedule Full Tower
                            </Badge>
                          </div>
                          <p className="text-[12px] text-muted-foreground leading-relaxed">
                            {t("steel.contracts.strategy.tower.cardDesc" as never, { curr: contractCurrency })}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={preloadDelta4000}
                          className="h-8 text-[11.5px] shrink-0 border-primary/30 text-primary hover:bg-primary/5"
                        >
                          {t("steel.contracts.strategy.tower.preloadBtn" as never)}
                        </Button>
                      </div>

                      {/* Multi-Select & Search Container */}
                      <div className="space-y-3 p-3.5 rounded-xl bg-muted/10 border border-muted/30">
                        {/* Search Input and Bulk Selection Buttons */}
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                          <div className="relative flex-1">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              value={towerSearchTerm}
                              onChange={e => setTowerSearchTerm(e.target.value)}
                              placeholder={t("steel.contracts.strategy.tower.searchPlaceholder" as never)}
                              className="h-8 text-[12px] pl-8 pr-7 bg-background"
                            />
                            {towerSearchTerm && (
                              <button
                                type="button"
                                onClick={() => setTowerSearchTerm("")}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={selectAllFilteredTowers}
                              className="h-8 text-[11px] gap-1 border-border/80 hover:bg-primary/5 hover:text-primary font-medium"
                            >
                              <Check className="w-3 h-3 text-primary" />
                              {t("steel.contracts.strategy.tower.selectAll" as never)}
                              {filteredFullTowers.length < availableFullTowers.length && ` (${filteredFullTowers.length})`}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={deselectAllTowers}
                              disabled={selectedTowerKeys.length === 0}
                              className="h-8 text-[11px] gap-1 text-muted-foreground hover:text-danger"
                            >
                              <X className="w-3 h-3" />
                              {t("steel.contracts.strategy.tower.deselectAll" as never)}
                            </Button>
                          </div>
                        </div>

                        {/* Selection summary indicator */}
                        <div className="flex items-center justify-between text-[11.5px] px-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-foreground">
                              {t("steel.contracts.strategy.tower.selectedSummary" as never, { count: selectedTowerKeys.length, total: availableFullTowers.length })}
                            </span>
                            {selectedTowerKeys.length > 0 && selectedTowerKeys.length < availableFullTowers.length && (
                              <span className="text-muted-foreground">
                                {t("steel.contracts.strategy.tower.excludedSummary" as never, { count: availableFullTowers.length - selectedTowerKeys.length })}
                              </span>
                            )}
                          </div>
                          {towerSearchTerm && (
                            <span className="text-[11px] text-muted-foreground">
                              {filteredFullTowers.length} coincidencia(s)
                            </span>
                          )}
                        </div>

                        {/* Scrollable multi-select grid */}
                        <div className="max-h-56 overflow-y-auto border border-border/60 rounded-lg p-2 bg-background/80 grid grid-cols-1 sm:grid-cols-2 gap-1.5 select-none">
                          {filteredFullTowers.length > 0 ? (
                            filteredFullTowers.map(ft => {
                              const isSelected = selectedTowerKeys.includes(ft);
                              const existingSurcharge = modelSurcharges.find(m => m.model.toLowerCase() === ft.toLowerCase());
                              return (
                                <div
                                  key={ft}
                                  onClick={() => toggleTowerSelection(ft)}
                                  className={cn(
                                    "flex items-center justify-between p-2 rounded-md border text-[12px] cursor-pointer transition-all gap-2",
                                    isSelected 
                                      ? "border-primary/50 bg-primary/10 text-foreground font-medium shadow-2xs" 
                                      : "border-border/40 bg-muted/5 hover:bg-muted/30 text-muted-foreground"
                                  )}
                                >
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <Checkbox
                                      checked={isSelected}
                                      onCheckedChange={() => toggleTowerSelection(ft)}
                                      className="data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground shrink-0"
                                    />
                                    <span className="font-mono text-[11px] truncate font-semibold">{ft}</span>
                                  </div>
                                  {existingSurcharge && (
                                    <Badge variant="outline" className="text-[9.5px] font-bold text-purple-700 bg-purple-50 border-purple-200 shrink-0">
                                      +{existingSurcharge.amount} {contractCurrency}/t
                                    </Badge>
                                  )}
                                </div>
                              );
                            })
                          ) : (
                            <div className="col-span-full text-center py-6 text-[12px] text-muted-foreground italic">
                              {t("steel.contracts.strategy.tower.noMatching" as never)}
                            </div>
                          )}
                        </div>

                        {/* Batch Action Bar */}
                        <div className={cn(
                          "p-3 rounded-lg border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5",
                          selectedTowerKeys.length > 0 
                            ? "bg-primary/5 border-primary/30" 
                            : "bg-muted/10 border-border/40 opacity-70"
                        )}>
                          <div className="space-y-0.5">
                            <span className="text-[12px] font-semibold text-foreground flex items-center gap-1.5">
                              <span>⚡</span>
                              {t("steel.contracts.strategy.tower.batchBarTitle" as never, { count: selectedTowerKeys.length })}
                            </span>
                            <p className="text-[10.5px] text-muted-foreground">
                              {lang === "es" ? "Añade o actualiza el recargo (+EUR/t) de todas las torres seleccionadas a la vez." : "Add or update the surcharge (+EUR/t) of all selected towers at once."}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative w-28">
                              <Input
                                type="number"
                                step="any"
                                value={newModelAmount}
                                onChange={e => setNewModelAmount(e.target.value)}
                                placeholder="+ Coste"
                                className="h-8 text-[12px] pr-9 text-right font-bold bg-background"
                              />
                              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-muted-foreground pointer-events-none">
                                {contractCurrency}/t
                              </span>
                            </div>
                            <Input
                              value={newModelNotes}
                              onChange={e => setNewModelNotes(e.target.value)}
                              placeholder={t("steel.contracts.strategy.tower.notesPlaceholder" as never)}
                              className="h-8 text-[12px] w-48 bg-background"
                            />
                            <Button
                              type="button"
                              onClick={() => applyBatchModelSurcharges()}
                              disabled={selectedTowerKeys.length === 0}
                              size="sm"
                              className="h-8 text-[11.5px] font-semibold gap-1 bg-primary text-primary-foreground shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              {t("steel.contracts.strategy.tower.batchApplyBtn" as never, { count: selectedTowerKeys.length })}
                            </Button>
                          </div>
                        </div>
                      </div>

                      {/* List of Added Full Towers */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[12.5px] font-bold text-foreground">
                            {t("steel.contracts.strategy.tower.configuredTitle" as never)} ({modelSurcharges.length})
                          </span>
                          {modelSurcharges.length > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={clearAllModelSurcharges}
                              className="h-6 text-[11px] text-danger hover:text-danger hover:bg-danger/10 px-2"
                            >
                              {t("steel.contracts.strategy.tower.clearAllConfigured" as never)}
                            </Button>
                          )}
                        </div>

                        {modelSurcharges.length > 0 ? (
                          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                            {modelSurcharges.map(ms => (
                              <div key={ms.id} className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-card hover:bg-muted/5 transition-colors gap-3">
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                  <Badge variant="outline" className="text-[11px] font-mono font-bold text-foreground bg-muted/20 shrink-0">
                                    {ms.model}
                                  </Badge>
                                  {ms.notes && (
                                    <span className="text-[11.5px] text-muted-foreground truncate">{ms.notes}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="relative w-28">
                                    <Input
                                      type="number"
                                      step="any"
                                      value={ms.amount}
                                      onChange={e => updateModelSurcharge(ms.id, "amount", e.target.value)}
                                      className="h-8 text-[12px] font-bold pr-10 text-right"
                                    />
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-bold text-muted-foreground pointer-events-none">
                                      +{contractCurrency}/t
                                    </span>
                                  </div>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => removeModelSurcharge(ms.id)}
                                    className="h-8 w-8 p-0 text-danger hover:text-danger hover:bg-danger/10"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[12px] text-muted-foreground italic text-center py-4 bg-muted/5 rounded-lg border border-dashed border-border">
                            {t("steel.contracts.strategy.tower.empty" as never)}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="space-y-0.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.pricing")} <span className="text-danger">*</span></Label>
                    <p className="text-[12px] text-muted-foreground">{t("steel.contracts.new.pricingDesc")}</p>
                  </div>
                  <Button type="button" variant="outline" onClick={addCurrency} className="h-9 text-[13px] px-4 bg-muted/20">
                    <Plus className="w-4 h-4 mr-2" /> {t("steel.contracts.new.addCondition")}
                  </Button>
                </div>

                <div className="bg-muted/5 border border-border rounded-xl p-4 space-y-3 shadow-sm">
                  <div className="hidden md:grid grid-cols-[160px_90px_130px_1fr_40px] gap-3 px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <div>{t("steel.contracts.details.basePrices.type") || "Tipo"}</div>
                    <div className="text-center">{t("steel.contracts.details.currencies.title") || "Moneda"}</div>
                    <div>{t("steel.contracts.details.basePrices.basePrice") || "Coste"} <span className="text-danger">*</span></div>
                    <div>{t("steel.contracts.details.basePrices.condition") || "Condición / Detalle"}</div>
                    <div></div>
                  </div>

                  {currencies.map((curr, idx) => {
                    const getConditionLabel = (cond: string) => {
                      switch (cond) {
                        case "Base Price": return t("steel.contracts.new.cond.base");
                        case "Quality Grade": return t("steel.contracts.new.cond.quality");
                        case "Thickness": return t("steel.contracts.new.cond.thickness");
                        case "Weight": return t("steel.contracts.new.cond.weight");
                        case "Length": return t("steel.contracts.new.cond.length");
                        case "Z-Testing": return t("steel.contracts.new.cond.ztest");
                        case "Base Metal Surcharge": return t("steel.contracts.new.cond.baseMetal");
                        case "Alloy Surcharge": return t("steel.contracts.new.cond.alloy");
                        case "Tower Model": return t("steel.contracts.new.cond.towerModel" as never) || "Modelo de Torre";
                        case "Custom...": return t("steel.contracts.new.cond.custom");
                        default: return cond;
                      }
                    };
                    const getPlaceholder = (cond: string) => {
                      switch (cond) {
                        case "Thickness": return t("steel.contracts.new.cond.placeholder.thickness");
                        case "Weight": return t("steel.contracts.new.cond.placeholder.weight");
                        case "Length": return t("steel.contracts.new.cond.placeholder.length");
                        case "Tower Model": return t("steel.contracts.new.cond.placeholder.towerModel" as never) || "Ej. N163/5.X, N149/5.X...";
                        default: return t("steel.contracts.new.cond.placeholder.other");
                      }
                    };

                    return (
                      <div key={idx} className="grid grid-cols-[160px_90px_130px_1fr_auto] gap-3 items-start bg-background p-3 rounded-lg border border-border shadow-sm">
                        <div>
                          <select value={curr.type} onChange={e => updateCurrency(idx, "type", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/10 px-3 text-[13px] font-medium">
                            {PREDEFINED_CONDITIONS.map(cond => <option key={cond} value={cond}>{getConditionLabel(cond)}</option>)}
                          </select>
                        </div>
                        <div>
                          <div className="h-10 flex items-center justify-center px-2 rounded-md border border-primary/20 bg-primary/5 text-[12px] font-bold text-primary select-none">
                            {contractCurrency}/t
                          </div>
                        </div>
                        <div className="relative">
                          <Input 
                            type="number" 
                            step="any"
                            value={curr.basePrice} 
                            onChange={e => updateCurrency(idx, "basePrice", e.target.value)} 
                            placeholder={t("steel.contracts.new.cond.cost")} 
                            className="h-10 text-[13px] font-semibold pr-10 text-right" 
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground pointer-events-none">
                            {contractCurrency}
                          </span>
                        </div>
                        <div>
                          {curr.type === "Quality Grade" ? (
                            <>
                              <Input
                                list="available-grades"
                                value={curr.conditions.replace("Grade: ", "") === "Quality Grade" ? "" : curr.conditions.replace("Grade: ", "")}
                                onChange={e => updateCurrency(idx, "conditions", `Grade: ${e.target.value.toUpperCase()}`)}
                                onBlur={e => {
                                  const val = e.target.value.trim().toUpperCase();
                                  if (val && !steelGrades.includes(val)) {
                                    setSteelGrades(prev => [...prev, val]);
                                  }
                                }}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const val = e.currentTarget.value.trim().toUpperCase();
                                    if (val && !steelGrades.includes(val)) {
                                      setSteelGrades(prev => [...prev, val]);
                                    }
                                  }
                                }}
                                placeholder={t("steel.contracts.new.gradeExample")}
                                className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px]"
                              />
                              <datalist id="available-grades">
                                {steelGrades.map(grade => (
                                  <option key={grade} value={grade} />
                                ))}
                              </datalist>
                            </>
                          ) : curr.type === "Tower Model" ? (
                            <>
                              <Input
                                list="available-tower-models"
                                value={curr.conditions.replace(/^(Model: |Modelo: )/i, "") === "Tower Model" ? "" : curr.conditions.replace(/^(Model: |Modelo: )/i, "")}
                                onChange={e => updateCurrency(idx, "conditions", `Model: ${e.target.value.trim()}`)}
                                placeholder={t("steel.contracts.new.cond.placeholder.towerModel" as never)}
                                className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px]"
                              />
                              <datalist id="available-tower-models">
                                {NORDEX_TOWER_MODELS.map(model => (
                                  <option key={model} value={model} />
                                ))}
                              </datalist>
                            </>
                          ) : curr.type !== "Base Price" ? (
                            <Input 
                              value={curr.conditions === curr.type ? "" : curr.conditions} 
                              onChange={e => updateCurrency(idx, "conditions", e.target.value)} 
                              placeholder={getPlaceholder(curr.type)}
                              className="h-10 text-[13px]" 
                            />
                          ) : (
                            <Input 
                              value={curr.conditions === "Base Price" ? "" : curr.conditions} 
                              onChange={e => updateCurrency(idx, "conditions", e.target.value)} 
                              placeholder="Base Price"
                              className="h-10 text-[13px]" 
                            />
                          )}
                        </div>
                        {currencies.length > 1 ? (
                          <Button variant="ghost" onClick={() => removeCurrency(idx)} className="h-10 w-10 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-4 h-4" /></Button>
                        ) : <div className="w-10" />}
                      </div>
                    );
                  })}
                </div>
                </div>
                )}

                {/* Tower Batch Size Surcharges Card */}
                <div className="rounded-xl border border-border bg-background p-5 space-y-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Factory className="w-4 h-4 text-primary" />
                        <h4 className="text-[14px] font-bold text-foreground">
                          {t("steel.contracts.batch.calloutTitle" as never)}
                        </h4>
                        <Badge variant="outline" className="text-[10.5px] font-semibold bg-primary/5 text-primary border-primary/20">
                          {lang === "es" ? `Aplicado a la chapa (${contractCurrency}/t)` : `Applied to plate steel (${contractCurrency}/t)`}
                        </Badge>
                      </div>
                      <p className="text-[12px] text-muted-foreground mt-1 leading-relaxed">
                        {t("steel.contracts.batch.calloutDesc" as never, { curr: contractCurrency })}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[
                      { key: "tower1" as const, label: lang === "es" ? "1 Torre" : "1 Tower", sub: lang === "es" ? "Piloto / Prototipo" : "Pilot / Proto", defaultVal: 80 },
                      { key: "tower2" as const, label: lang === "es" ? "2 Torres" : "2 Towers", sub: lang === "es" ? "Micro-lote" : "Micro batch", defaultVal: 50 },
                      { key: "tower3" as const, label: lang === "es" ? "3 Torres" : "3 Towers", sub: lang === "es" ? "Lote reducido" : "Small batch", defaultVal: 30 },
                      { key: "tower4" as const, label: lang === "es" ? "4 Torres" : "4 Towers", sub: lang === "es" ? "Lote mínimo" : "Min batch", defaultVal: 15 },
                      { key: "towerOver4" as const, label: lang === "es" ? "> 4 Torres" : "> 4 Towers", sub: lang === "es" ? "Serie (Sin recargo)" : "Series (Standard)", defaultVal: 0 },
                    ].map(tier => (
                      <div key={tier.key} className="p-3 rounded-lg border border-border/80 bg-muted/5 hover:border-primary/40 transition-colors flex flex-col justify-between gap-2">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-[13px] font-bold text-foreground">{tier.label}</span>
                            <span className="text-[10px] text-muted-foreground">{tier.sub}</span>
                          </div>
                        </div>
                        <div className="relative mt-1">
                          <Input
                            type="number"
                            step="any"
                            min="0"
                            value={towerBatchSurcharges[tier.key]}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setTowerBatchSurcharges(prev => ({ ...prev, [tier.key]: val }));
                            }}
                            className="h-9 text-[13px] font-bold pr-11 text-right bg-background"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground pointer-events-none">
                            +{contractCurrency}/t
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Info tip: plate technical surcharges */}
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200/60 bg-emerald-50/40 px-4 py-3">
                  <span className="text-emerald-600 mt-0.5 shrink-0 text-[15px]">📐</span>
                  <div className="text-[12px] text-emerald-900/80 leading-relaxed">
                    <span className="font-bold">{lang === "es" ? "Recargos técnicos de chapa (Espesor / Grado):" : "Plate Technical Surcharges (Thickness / Grade):"}</span>{" "}
                    {lang === "es"
                      ? "Agrégalos en la tabla de Precios Base de arriba usando el tipo \"Thickness\" o \"Quality Grade\". Por ejemplo: 'Thickness ≥40mm → +25 €/t', 'Grade S420M → +45 €/t'. En la vista de detalle del contrato aparecerán clasificados automáticamente en la sección \"Técnicos de Chapa\"."
                      : "Add them in the Base Prices table above using the \"Thickness\" or \"Quality Grade\" condition types. E.g. 'Thickness ≥40mm → +25 €/t', 'Grade S420M → +45 €/t'. In the contract detail view they'll automatically appear under the \"Plate Technical\" section."}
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
                          <select value={draft.id} onChange={e => updateManufacturerDraft(r, "id", e.target.value)} className="h-10 rounded-md border border-border bg-muted/5 px-3 text-[13px] min-w-[220px]">
                            <option value="">Add Tower Manufacturer</option>
                            {regionManufacturers.filter(m => !manufacturers.some(x => x.id === m.id)).map(m => <option key={m.id} value={m.id}>{m.name} ({m.country})</option>)}
                          </select>
                          <Input type="number" min="0" value={draft.moq} onChange={e => updateManufacturerDraft(r, "moq", e.target.value)} placeholder="Min Qty (t)" className="h-10 text-[13px] w-[130px]" />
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
                          <select 
                              value={draft.paymentTerms} 
                              onChange={e => updateManufacturerDraft(r, "paymentTerms", e.target.value)} 
                              className="h-10 rounded-md border border-border bg-background px-3 text-[13px] w-[140px]"
                            >
                              <option value="">Payment Term *</option>
                              {PAYMENT_TERMS.map(pt => <option key={pt} value={pt}>{pt}</option>)}
                            </select>
                            <Button variant="secondary" type="button" onClick={() => addManufacturer(r)} disabled={!draft.id || !draft.paymentTerms} className="h-10 px-5 text-[13px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 ml-auto shadow-sm">{t("common.add" as any) || "Add"}</Button>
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
                                      {m.moq && <span className="text-muted-foreground"><span className="text-foreground/70 font-semibold">MOQ:</span> {m.moq}t</span>}
                                      {m.transitTime && <span className="text-muted-foreground"><span className="text-foreground/70 font-semibold">Transit:</span> {m.transitTime} wks</span>}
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
                    <Label className="text-[14px] font-bold text-foreground">{t("steel.contracts.new.maxWeight")} <span className="text-danger">*</span></Label>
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

  const years = useMemo(() => [...new Set(contracts.map(c => c.year))].sort((a, b) => b - a), [contracts]);

  const updateStatus = (id: string, newStatus: Contract["status"]) => {
    setContracts(contracts.map(c => c.id === id ? { ...c, status: newStatus } : c));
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
      const toastId = toast.loading("Duplicando contrato...");
      const res = await createSteelContract({ data: cloned });
      cloned.id = res.id;
      setContracts([cloned, ...contracts]);
      toast.success("Contrato duplicado correctamente", { id: toastId });
    } catch (err: any) {
      toast.error(err.message || "Error al duplicar el contrato");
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
      actions={<NewContractDialog onAdd={(c) => { setContracts([c, ...contracts]); }} contracts={contracts} manufacturersDb={manufacturers} suppliersDb={suppliersList} projects={projects} />}
    >
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("steel.contracts.kpi.active")}</p>
          <p className="mt-2 text-3xl font-light text-foreground">{activeCount}</p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-success/5 to-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-success uppercase tracking-wider">{t("steel.contracts.kpi.available")}</p>
          <p className="mt-2 text-3xl font-light text-success">{new Intl.NumberFormat("en-US").format(totalVolume - totalConsumed)}<span className="text-[14px] font-normal text-success/70 ml-1">t</span></p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("steel.contracts.kpi.volume")}</p>
          <p className="mt-2 text-3xl font-light text-foreground">{new Intl.NumberFormat("en-US").format(totalVolume)}<span className="text-[14px] font-normal text-muted-foreground ml-1">t</span></p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("steel.contracts.kpi.consumed")}</p>
          <p className="mt-2 text-3xl font-light text-foreground">{new Intl.NumberFormat("en-US").format(totalConsumed)}<span className="text-[14px] font-normal text-muted-foreground ml-1">t</span></p>
        </Card>
      </div>

      <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
        {/* Toolbar */}
        <div className="px-6 py-5 border-b border-muted/50 flex flex-wrap items-center gap-4">
          <div className="relative w-[300px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/70" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("steel.contracts.search.placeholder")} className="pl-10 h-10 text-[13.5px] bg-white border border-border/60 shadow-sm focus-visible:ring-1 focus-visible:ring-primary/30 rounded-xl hover:border-border transition-all" />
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
                className="h-9 flex items-center justify-center rounded-xl border-0 bg-destructive/10 px-3 text-[13px] font-medium text-destructive hover:bg-destructive/20 focus:ring-1 focus:ring-destructive/30 outline-none cursor-pointer transition-colors mr-1"
                title="Limpiar filtros"
              >
                <FilterX className="h-4 w-4" />
              </button>
            ) : (
              <Filter className="h-4 w-4 text-muted-foreground mr-1" />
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
          <table className="w-full text-[13.5px]">
            <thead className="bg-muted/20 border-b-2 border-muted/30">
              <tr className="text-left text-[11px] uppercase tracking-widest text-muted-foreground/80">
                <th className="px-6 py-4 font-bold">{t("steel.contracts.table.status")}</th>
                <th className="px-4 py-4 font-bold">{t("steel.contracts.table.volume")}</th>
                <th className="px-4 py-4 font-bold">{t("steel.contracts.table.contract")}</th>
                <th className="px-4 py-4 font-bold">{t("steel.contracts.table.supplier")}</th>
                <th className="px-4 py-4 font-bold">{t("steel.contracts.table.region")}</th>
                <th className="px-4 py-4 font-bold">{t("steel.contracts.table.country")}</th>
                <th className="px-4 py-4 font-bold">{t("steel.contracts.table.destination")}</th>
                <th className="px-4 py-4 font-bold">{t("steel.contracts.table.incoterm")}</th>
                <th className="px-4 py-4 font-bold" title={t("steel.contracts.table.validityTooltip" as never)}>
                  <div className="flex items-center gap-1 cursor-help">
                    <span>{t("steel.contracts.table.validity")}</span>
                    <span className="text-[9px] font-mono px-1 py-0.5 bg-muted/70 rounded text-muted-foreground font-semibold">PO</span>
                  </div>
                </th>
                <th className="px-4 py-4 font-bold text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-muted/20">
              {filtered.map((c) => (
                <tr 
                  key={c.id} 
                  onClick={() => navigate({ to: '/steel/contracts/$id', params: { id: c.id } })}
                  className="hover:bg-muted/10 transition-colors group cursor-pointer"
                >
                  <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-3">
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
                      <Button onClick={() => cloneContract(c.id)} variant="outline" size="sm" className="h-6 w-7 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/20 transition-all shadow-sm rounded bg-white" title="Duplicar Contrato">
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="w-[280px]">
                      <ContractBar contract={c} projects={projects} />
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span className="font-mono bg-muted/30 px-2 py-1.5 rounded text-[12px] font-semibold tracking-tight">{c.contractName || c.id}</span>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-semibold text-foreground text-[14px]">{c.supplierName}</div>
                  </td>
                  <td className="px-4 py-4 text-[13px] text-muted-foreground font-medium">
                    {Object.keys(REGIONS).find(r => REGIONS[r].includes(c.supplierCountry)) || "N/A"}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
                      <Globe2 className="h-3.5 w-3.5 opacity-70" /> {COUNTRY_NAMES[c.supplierCountry] || c.supplierCountry}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap gap-1.5 max-w-[200px]">
                      {c.allowedManufacturers.slice(0, 3).map(m => {
                        const tm = manufacturers.find(x => x.id === m.manufacturerId);
                        return (
                        <Badge key={m.manufacturerId} variant="secondary" className="font-medium bg-muted/40 text-foreground border-border/50 text-[10.5px] px-2 h-5 flex items-center gap-1 hover:bg-muted/60 transition-colors">
                          <Factory className="w-2.5 h-2.5 text-muted-foreground" />
                          {tm ? tm.name : m.manufacturerId}
                        </Badge>
                      )})}
                      {c.allowedManufacturers.length > 3 && (
                        <Badge variant="secondary" className="font-medium bg-muted/40 text-foreground border-border/50 text-[10.5px] px-2 h-5 flex items-center gap-1 hover:bg-muted/60 transition-colors">
                          +{c.allowedManufacturers.length - 3}
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-muted-foreground text-[12.5px] font-medium whitespace-nowrap">
                    {c.incoterm || <span className="text-primary font-semibold italic text-[11px] bg-primary/5 px-2 py-0.5 rounded-full">{t("steel.contracts.table.multiple")}</span>}
                  </td>
                  <td className="px-4 py-4 text-muted-foreground text-[12.5px] font-medium whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" /> 
                      {c.validUntil.includes('/') ? `${c.validUntil.split('/')[0]}/${c.validUntil.split('/')[1]}/${c.validUntil.split('/')[2]?.slice(-2) || ''}` : `${c.validUntil.split('-')[2]}/${c.validUntil.split('-')[1]}/${c.validUntil.split('-')[0]?.slice(-2) || ''}`}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">{t("steel.contracts.table.empty")}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        </Card>
      </PageShell>
    );
  }
