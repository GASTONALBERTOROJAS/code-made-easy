import { useState, useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ArrowLeft, Edit, Factory, Building2, Calendar, Clock, DollarSign, Activity,
  Plus, Trash2, Globe2, TrendingUp, TrendingDown, AlertTriangle,
  FolderKanban, BarChart3, History, Coins, MapPin, CheckCircle, ChevronDown, X, Layers
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { COUNTRY_NAMES, REGIONS, PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS, incotermIncludesFreight, isManufacturerInRegion, INCOTERMS } from "@/lib/constants";
import { getProjectsForContract, type Contract, type Project, type CurrencyOption, type MonthlyQuota } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { getTowerManufacturers } from "@/functions/projects";

import { 
  getFlangesContracts, 
  getFlangesDemandProjects,
  updateContractBaseInfo,
  addContractSurcharge,
  removeContractSurcharge,
  addContractNegotiation
} from "@/functions/flanges-contracts";

export const Route = createFileRoute("/flanges/contracts/$id")({
  loader: async () => {
    const { projects, contracts } = await getFlangesDemandProjects();
    const manufacturers = await getTowerManufacturers();
    return { contracts, projects, manufacturers };
  },
  component: ContractDetail,
});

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
  "Custom..."
];

function formatDiameterRange(min?: number, max?: number): string {
  if ((min === undefined || min === null) && (max === undefined || max === null)) {
    return "—";
  }
  const minNum = Number(min);
  const maxNum = Number(max);

  if ((min === 0 || minNum === 0 || isNaN(minNum)) && maxNum === 5) {
    return "D ≤ 5.0m";
  }
  if (minNum === 5 && maxNum === 5.6) {
    return "5.0m < D ≤ 5.6m";
  }
  if (minNum === 5.6 && (maxNum >= 5.6 || isNaN(maxNum) || maxNum === 99 || maxNum === 10)) {
    return "D > 5.6m";
  }

  // Fallback for custom or older ranges
  if (!isNaN(minNum) && !isNaN(maxNum) && maxNum > 0 && maxNum < 90) {
    if (minNum === 0) return `D ≤ ${maxNum}m`;
    return `${minNum}m - ${maxNum}m`;
  }
  if (!isNaN(minNum) && minNum > 0) return `D > ${minNum}m`;
  if (!isNaN(maxNum) && maxNum > 0 && maxNum < 90) return `D ≤ ${maxNum}m`;
  return "—";
}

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
      name.toLowerCase().includes(lower) || code.toLowerCase().includes(lower)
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
              "h-7 w-full min-w-[130px] justify-between px-2 text-[11px] font-normal border-input bg-white hover:bg-slate-50",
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
                    <span className="truncate">{name}</span>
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
                className="hover:text-destructive ml-0.5"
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

function AddSurchargeDialog({ onAdd, availableCurrencies }: { onAdd: (s: any) => void, availableCurrencies: string[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [surchargeType, setSurchargeType] = useState("thickness");
  const [condition, setCondition] = useState("");
  const [amount, setAmount] = useState("");
  const [isIndexed, setIsIndexed] = useState(false);
  const [indexSource, setIndexSource] = useState("");
  const [formula, setFormula] = useState("");
  const [currency, setCurrency] = useState(availableCurrencies[0] || "EUR");

  const handleSave = () => {
    if (!condition) return;
    
    // Generate description based on type
    const typeLabels: Record<string, string> = {
      thickness: t("flanges.contracts.details.dialog.surcharge.typeThickness"),
      width: t("flanges.contracts.details.dialog.surcharge.typeWidth"),
      weight: t("flanges.contracts.details.dialog.surcharge.typeWeight"),
      grade: t("flanges.contracts.details.dialog.surcharge.typeGrade"),
    };
    const finalDesc = surchargeType === "custom" ? condition : `${typeLabels[surchargeType]} ${condition}`;
    
    onAdd({ id: `S-${Date.now()}`, type: surchargeType, description: finalDesc, isIndexed, amount: Number(amount) || 0, currency: !isIndexed ? currency : undefined, indexSource: isIndexed ? indexSource : undefined, formula: isIndexed ? formula : undefined });
    setOpen(false); setCondition(""); setSurchargeType("thickness"); setAmount(""); setIsIndexed(false); setIndexSource(""); setFormula(""); setCurrency("EUR");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 text-[11px] gap-1.5"><Plus className="h-3 w-3" /> {t("flanges.contracts.details.dialog.surcharge.trigger")}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader><DialogTitle>{t("flanges.contracts.details.dialog.surcharge.title")}</DialogTitle></DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.type")}</Label>
              <select value={surchargeType} onChange={e => setSurchargeType(e.target.value)} className="h-9 text-[13px] rounded-md border border-input bg-transparent px-3 py-1 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                <option value="thickness">{t("flanges.contracts.details.dialog.surcharge.typeThickness")}</option>
                <option value="width">{t("flanges.contracts.details.dialog.surcharge.typeWidth")}</option>
                <option value="weight">{t("flanges.contracts.details.dialog.surcharge.typeWeight")}</option>
                <option value="grade">{t("flanges.contracts.details.dialog.surcharge.typeGrade")}</option>
                <option value="custom">{t("flanges.contracts.details.dialog.surcharge.typeCustom")}</option>
              </select>
            </div>
            <div className="grid gap-2">
              <Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.desc")}</Label>
              <Input value={condition} onChange={e => setCondition(e.target.value)} placeholder={surchargeType === "custom" ? t("flanges.contracts.details.dialog.surcharge.placeholderCustom") : t("flanges.contracts.details.dialog.surcharge.placeholderCondition")} className="h-9 text-[13px]" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input type="checkbox" id="s-idx" checked={isIndexed} onChange={e => setIsIndexed(e.target.checked)} className="rounded" />
            <Label htmlFor="s-idx" className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.indexed")}</Label>
          </div>
          {!isIndexed ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.fixed_value")}</Label>
                <Input type="number" value={amount} onChange={e => setAmount(e.target.value)} className="h-9 text-[13px]" />
              </div>
              <div className="grid gap-2">
                <Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.currency")}</Label>
                <select value={currency} onChange={e => setCurrency(e.target.value)} className="h-9 text-[13px] rounded-md border border-input bg-transparent px-3 py-1 shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                  {availableCurrencies.length > 0 ? (
                    availableCurrencies.map(c => <option key={c} value={c}>{c === "EUR" ? "€/kg" : c === "USD" ? "$/kg" : c === "CNY" ? "¥/kg" : c === "INR" ? "₹/kg" : `${c}/kg`}</option>)
                  ) : (
                    <>
                      <option value="EUR">€/kg</option>
                      <option value="USD">$/kg</option>
                      <option value="CNY">¥/kg</option>
                      <option value="INR">₹/kg</option>
                    </>
                  )}
                </select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2"><Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.index")}</Label><Input value={indexSource} onChange={e => setIndexSource(e.target.value)} className="h-9 text-[13px]" /></div>
              <div className="grid gap-2"><Label className="text-[12px]">{t("flanges.contracts.details.dialog.surcharge.formula")}</Label><Input value={formula} onChange={e => setFormula(e.target.value)} className="h-9 text-[13px]" /></div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="h-9 text-[13px]">{t("flanges.contracts.details.dialog.cancel")}</Button>
          <Button onClick={handleSave} className="h-9 text-[13px] bg-primary">{t("flanges.contracts.details.dialog.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


interface TierPriceEntry {
  id?: string;
  amount: string | number;
  currency: string;
  applicableCountries: string[];
}

interface TierGroup {
  type: string;
  minDiameter?: number;
  maxDiameter?: number;
  conditions: string;
  thresholdSets?: number;
  tierLabel?: string;
  incoterm?: string;
  id?: string;
  prices: TierPriceEntry[];
}

function groupContractCurrencies(currencies: any[]): TierGroup[] {
  if (!currencies || !Array.isArray(currencies)) return [];
  const groups: TierGroup[] = [];

  for (const c of currencies) {
    const matching = groups.find(g => 
      (g.type || "Base Price") === (c.type || "Base Price") &&
      (g.conditions || "") === (c.conditions || "") &&
      (g.thresholdSets === (c.thresholdSets !== null && c.thresholdSets !== undefined && c.thresholdSets !== "" ? Number(c.thresholdSets) : undefined)) &&
      (g.tierLabel || "") === (c.tierLabel || "") &&
      Number(g.minDiameter || 0) === Number(c.minDiameter || 0) &&
      Number(g.maxDiameter || 0) === Number(c.maxDiameter || 0)
    );

    const priceEntry: TierPriceEntry = {
      id: c.id,
      amount: c.basePrice ?? c.amount ?? "",
      currency: c.currency || "EUR",
      applicableCountries: c.applicableCountries || []
    };

    if (matching) {
      matching.prices.push(priceEntry);
    } else {
      groups.push({
        type: c.type || "Base Price",
        minDiameter: c.minDiameter !== null && c.minDiameter !== undefined ? Number(c.minDiameter) : undefined,
        maxDiameter: c.maxDiameter !== null && c.maxDiameter !== undefined ? Number(c.maxDiameter) : undefined,
        conditions: c.conditions || "",
        thresholdSets: c.thresholdSets !== null && c.thresholdSets !== undefined && c.thresholdSets !== "" ? Number(c.thresholdSets) : undefined,
        tierLabel: c.tierLabel || "",
        incoterm: c.incoterm,
        id: c.id,
        prices: [priceEntry]
      });
    }
  }

  // Ensure each group has at least one price entry
  groups.forEach(g => {
    if (g.prices.length === 0) {
      g.prices.push({ amount: "", currency: "EUR", applicableCountries: [] });
    }
  });

  return groups;
}

// ============================================================
// Main Component
// ============================================================
const diameterGroups = [
  { id: "4-5", minDiameter: 4.0, maxDiameter: 5.0 },
  { id: "5-6", minDiameter: 5.0, maxDiameter: 6.0 },
  { id: "6+", minDiameter: 6.0, maxDiameter: 10.0 }
];

function ContractDetail() {
  const { t, lang } = useI18n();
  const { id } = Route.useParams();
  const { contracts, projects, manufacturers: loaderManufacturers } = Route.useLoaderData();
  const baseContract = contracts.find((c: any) => c.id === id);
  const [contract, setContract] = useState(baseContract);
  const isDoorFrames = contract?.componentType === "door_frames";
  const [currentTab, setCurrentTab] = useState("projects");
  
  // History tab states
  const [isAddNoteOpen, setIsAddNoteOpen] = useState(false);
  const [newNoteDesc, setNewNoteDesc] = useState("");
  const [newNoteOutcome, setNewNoteOutcome] = useState<"approved" | "rejected" | "pending">("pending");

  const [forecastView, setForecastView] = useState<"weekly" | "monthly" | "yearly">("weekly");

  // --- Inline Edit States ---
  const [isEditingProjects, setIsEditingProjects] = useState(false);
  const [isEditingDetails, setIsEditingDetails] = useState(false);

  // Projects Draft
  const [draftSupplier, setDraftSupplier] = useState(contract?.supplierName || "");
  const [draftCountry, setDraftCountry] = useState((contract?.supplierCountry ? COUNTRY_NAMES[contract.supplierCountry] : undefined) || contract?.supplierCountry || "");
  const [draftVolume, setDraftVolume] = useState(String((contract?.targetVolumeSets && contract.targetVolumeSets > 0) ? contract.targetVolumeSets : (contract?.targetVolumeKg || "")));
  const [draftVolumeUnit, setDraftVolumeUnit] = useState<"sets" | "kg">((contract?.targetVolumeSets && contract.targetVolumeSets > 0) ? "sets" : "kg");
  const [draftIncotermScope, setDraftIncotermScope] = useState<"global" | "region" | "manufacturer">("global");
  const [draftGlobalIncoterm, setDraftGlobalIncoterm] = useState<string>("FCA");
  const [draftRegionalMatrix, setDraftRegionalMatrix] = useState<Record<string, {
    regionName: string;
    countries?: string[];
    routes?: any[];
    selectedMfrs?: string[];
    excludedMfrs?: string[];
    incoterm?: string;
    mfrIncoterms?: Record<string, string>;
    mfrRoutes?: Record<string, any[]>;
    pricingBlocks: Array<{
      currency: string;
      d5_exw?: number | "";
      d5_dap?: number | "";
      d5_56_exw?: number | "";
      d5_56_dap?: number | "";
      d_gt56_exw?: number | "";
      d_gt56_dap?: number | "";
    }>;
  }>>({});

  // Details Draft
  const [draftValidFrom, setDraftValidFrom] = useState(contract?.validFrom || "");
  const [draftValidUntil, setDraftValidUntil] = useState(contract?.validUntil || "");
  const [draftLeadTime, setDraftLeadTime] = useState(String(contract?.leadTimeDays || ""));
  const [draftSteelGrades, setDraftSteelGrades] = useState<string[]>(contract?.flangeTypes || []);
  const [draftCurrencies, setDraftCurrencies] = useState<TierGroup[]>(groupContractCurrencies(contract?.currencies || []));
  const [draftQuotas, setDraftQuotas] = useState<any[]>(contract?.monthlyQuotas || []);
  const [newGradeInput, setNewGradeInput] = useState("");

  const addPriceToTier = (tierIdx: number) => {
    const updated = [...draftCurrencies];
    const currentPrices = updated[tierIdx].prices || [];
    const firstCur = currentPrices[0]?.currency || "EUR";
    const nextCur = firstCur === "EUR" ? "USD" : "EUR";
    updated[tierIdx].prices = [
      ...currentPrices,
      { amount: "", currency: nextCur, applicableCountries: [] }
    ];
    setDraftCurrencies(updated);
  };

  const updatePriceInTier = (tierIdx: number, priceIdx: number, field: keyof TierPriceEntry, value: any) => {
    const updated = [...draftCurrencies];
    const currentPrices = [...updated[tierIdx].prices];
    currentPrices[priceIdx] = {
      ...currentPrices[priceIdx],
      [field]: value
    };
    updated[tierIdx].prices = currentPrices;
    setDraftCurrencies(updated);
  };

  const removePriceFromTier = (tierIdx: number, priceIdx: number) => {
    const updated = [...draftCurrencies];
    updated[tierIdx].prices = updated[tierIdx].prices.filter((_, idx) => idx !== priceIdx);
    setDraftCurrencies(updated);
  };

  const formatForSave = (d: string) => {
    if (!d) return "";
    if (d.includes("/")) {
      const parts = d.split("/");
      if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return d;
  };

  const startEditingProjects = () => {
    if (!contract) return;
    setDraftSupplier(contract.supplierName);
    setDraftCountry(COUNTRY_NAMES[contract.supplierCountry] || contract.supplierCountry);
    const hasSets = (contract.targetVolumeSets && contract.targetVolumeSets > 0);
    setDraftVolume(String(hasSets ? contract.targetVolumeSets : (contract.targetVolumeKg || "")));
    setDraftVolumeUnit(hasSets ? "sets" : "kg");
    
    const initialGlobal = (contract as any)?.globalIncoterm || (contract as any)?.incoterm || "FCA";
    setDraftGlobalIncoterm(initialGlobal);

    const mfrIncotermsList = (contract.allowedManufacturers || []).map((am: any) => am.incoterm).filter(Boolean);
    let detectedScope: "global" | "region" | "manufacturer" = (contract as any)?.incotermScope || "global";
    if (!(contract as any)?.incotermScope && mfrIncotermsList.length > 0) {
      const regionToIncoterms: Record<string, Set<string>> = {};
      (contract.allowedManufacturers || []).forEach((am: any) => {
        const reg = am.region || "Global";
        if (!regionToIncoterms[reg]) regionToIncoterms[reg] = new Set();
        if (am.incoterm) regionToIncoterms[reg].add(am.incoterm);
      });
      const hasDiffWithinRegion = Object.values(regionToIncoterms).some(set => set.size > 1);
      if (hasDiffWithinRegion) {
        detectedScope = "manufacturer";
      } else if (Object.keys(regionToIncoterms).length > 1 && new Set(mfrIncotermsList).size > 1) {
        detectedScope = "region";
      } else {
        detectedScope = "global";
      }
    }
    setDraftIncotermScope(detectedScope);

    const mmap: Record<string, any> = {};
    const matrixMap = new Map<string, string>(); // region -> id
    
    // Existing allowed manufacturer names in this contract
    const existingMfrNames = new Set((contract.allowedManufacturers || []).map((am: any) => am.manufacturerId));

    (contract.allowedManufacturers || []).forEach((am: any) => {
      const region = am.region || "Global";

      if (!matrixMap.has(region)) {
        const id = Math.random().toString(36).substr(2, 9);
        matrixMap.set(region, id);

        const existingNamesInRegion = (contract.allowedManufacturers || [])
          .filter((item: any) => (item.region || "Global") === region)
          .map((item: any) => item.manufacturerId || item.name);

        mmap[id] = {
          regionName: region,
          countries: am.countries || [],
          selectedMfrs: Array.from(new Set(existingNamesInRegion)),
          mfrRoutes: {},
          incoterm: am.incoterm || initialGlobal,
          mfrIncoterms: {},
          routes: am.routes ? JSON.parse(JSON.stringify(am.routes)) : [],
        };
      }

      const id = matrixMap.get(region)!;
      if (am.manufacturerId) {
        if (!mmap[id].mfrIncoterms) mmap[id].mfrIncoterms = {};
        mmap[id].mfrIncoterms[am.manufacturerId] = am.incoterm || mmap[id].incoterm || initialGlobal;
        if (am.routes && am.routes.length > 0) {
          mmap[id].mfrRoutes[am.manufacturerId] = JSON.parse(JSON.stringify(am.routes));
        }
      }
    });

    setDraftRegionalMatrix(mmap);
    setIsEditingProjects(true);
  };

  const saveProjects = async () => {
    if (!contract) return;
    const volNum = parseInt(draftVolume) || (draftVolumeUnit === "sets" ? 500 : 50000);
    const targetSets = draftVolumeUnit === "sets" ? volNum : Math.round(volNum / 50000);
    const targetKg = draftVolumeUnit === "sets" ? volNum * 50000 : volNum;

    const updatedContract = {
      ...contract,
      supplierName: draftSupplier,
      supplierCountry: draftCountry || "XX",
      targetVolumeKg: targetKg,
      targetVolumeSets: targetSets,
      globalIncoterm: draftIncotermScope === "global" ? draftGlobalIncoterm : undefined,
      incoterm: draftIncotermScope === "global" ? draftGlobalIncoterm : undefined,
      incotermScope: draftIncotermScope,
      allowedManufacturers: Object.entries(draftRegionalMatrix).flatMap(([id, pricing]: [string, any]) => {
        const allInRegion = (loaderManufacturers || []).filter((m: any) => isManufacturerInRegion(m, pricing.regionName));
        const selected = pricing.selectedMfrs !== undefined 
          ? pricing.selectedMfrs 
          : allInRegion.filter((m: any) => !pricing.excludedMfrs?.includes(m.name)).map((m: any) => m.name);
        const kept = allInRegion.filter((m: any) => selected.includes(m.name));

        return kept.map((m: any) => {
          const mfrKey = m.name;
          const mRoutes = pricing.mfrRoutes?.[mfrKey] || pricing.routes || [];
          const validRoutes = mRoutes.filter((rt: any) => rt.name && rt.weeks !== "").map((rt: any) => ({
            id: rt.id,
            name: rt.name,
            mode: rt.mode as any,
            weeks: Number(rt.weeks),
            cost: rt.cost !== "" && rt.cost !== undefined ? Number(rt.cost) : undefined,
            currency: rt.currency || (contract as any).primaryCurrency || "EUR",
          }));
          const firstTransit = validRoutes[0]?.weeks || (mRoutes[0]?.weeks ? Number(mRoutes[0].weeks) : undefined);
          const firstCost = validRoutes[0]?.cost || 0;
          const firstCurrency = validRoutes[0]?.currency || (contract as any).primaryCurrency || "EUR";
          const cName = (COUNTRY_NAMES as Record<string, string>)[m.country?.toUpperCase()] || m.country;

          const effMfrIncoterm = draftIncotermScope === "manufacturer"
            ? (pricing.mfrIncoterms?.[m.name] || pricing.incoterm || draftGlobalIncoterm || "FCA")
            : draftIncotermScope === "region"
              ? (pricing.incoterm || draftGlobalIncoterm || "FCA")
              : (draftGlobalIncoterm || "FCA");

          return {
            manufacturerId: m.name,
            region: pricing.regionName,
            countries: [cName],
            transitTimeWeeks: firstTransit,
            routes: validRoutes,
            freightCost: firstCost,
            freightCosts: firstCost > 0 ? [{ minDiameter: 0, maxDiameter: 10, cost: firstCost, dapCost: firstCost, exwCost: 0 }] : [],
            freightCurrency: firstCurrency,
            incoterm: effMfrIncoterm,
          };
        });
      })
    };
    setContract(updatedContract as any);
    await updateContractBaseInfo({ data: updatedContract as any });
    setIsEditingProjects(false);
  };

  const startEditingDetails = () => {
    setDraftValidFrom(contract?.validFrom || "");
    setDraftValidUntil(contract?.validUntil || "");
    setDraftLeadTime(String(contract?.leadTimeDays || ""));
    setDraftSteelGrades(contract?.flangeTypes || []);
    setDraftCurrencies(groupContractCurrencies(contract?.currencies || []));
    setDraftQuotas(contract?.monthlyQuotas || []);
    setIsEditingDetails(true);
  };

  const saveDetails = async () => {
    if (!contract) return;
    const unrolledCurrencies: any[] = [];
    draftCurrencies.forEach((g: TierGroup) => {
      (g.prices || []).forEach(p => {
        unrolledCurrencies.push({
          currency: p.currency || "EUR",
          basePrice: parseFloat(String(p.amount)) || 0,
          conditions: g.conditions || "Precio base",
          type: g.type || "Base Price",
          incoterm: g.incoterm,
          applicableCountries: p.applicableCountries || [],
          minDiameter: g.minDiameter !== undefined && g.minDiameter !== null ? Number(g.minDiameter) : undefined,
          maxDiameter: g.maxDiameter !== undefined && g.maxDiameter !== null ? Number(g.maxDiameter) : undefined,
          thresholdSets: g.thresholdSets !== undefined && g.thresholdSets !== null && (g.thresholdSets as any) !== "" ? Number(g.thresholdSets) : undefined,
          tierLabel: g.tierLabel || undefined
        });
      });
    });

    const updatedContract = {
      ...contract!,
      leadTimeDays: parseInt(draftLeadTime) || 0,
      validFrom: draftValidFrom || "",
      validUntil: draftValidUntil || "",
      plateConditions: {
        ...(contract as any)?.plateConditions,
        flangeTypes: draftSteelGrades,
      },
      currencies: unrolledCurrencies,
      monthlyQuotas: draftQuotas.map(q => ({
        month: q.month,
        maxTonnage: Number(q.maxTonnage) || 0,
        consumed: Number(q.consumed) || 0,
        regionScope: q.regionScope || "Global"
      })),
    };
    setContract(updatedContract as any);
    await updateContractBaseInfo({ data: updatedContract as any });
    setIsEditingDetails(false);
  };

  if (!contract) return <div className="p-8 text-center text-muted-foreground">{t("flanges.contracts.details.not_found")}</div>;

  const PROJECT_COLORS = ['var(--color-primary)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-info)', '#8C52FF', '#F25C05'];
  const assignedProjects = getProjectsForContract(contract?.id, projects as unknown as Project[]);

  const currentMonth = new Date().toISOString().slice(0, 7);
  
  let dynamicConsumed = 0;
  let predictedFutureVolume = 0;
  let dynamicConsumedSets = 0;
  let predictedFutureVolumeSets = 0;

  assignedProjects.forEach(p => {
    const assignment = (p.contractAssignments || []).find(a => a.contractId === contract?.id);
    if (!assignment) return;
    
    const projectMonth = p.exworksSchedule[0]?.month || "9999-99";
    
    if (projectMonth <= currentMonth) {
      dynamicConsumed += assignment.tonnageAssigned;
      dynamicConsumedSets += assignment.setsAssigned || 0;
    } else {
      predictedFutureVolume += assignment.tonnageAssigned;
      predictedFutureVolumeSets += assignment.setsAssigned || 0;
    }
  });

  const totalConsumed = (contract?.consumedVolumeKg || 0) + dynamicConsumed;
  const totalExpectedVolume = totalConsumed + predictedFutureVolume;
  
  const totalConsumedSets = (contract?.consumedVolumeSets || 0) + dynamicConsumedSets;
  const totalExpectedVolumeSets = totalConsumedSets + predictedFutureVolumeSets;

  const percentageUsed = Math.min((totalExpectedVolume / (contract?.targetVolumeKg || 1)) * 100, 100);
  const remaining = (contract?.targetVolumeKg || 0) - totalExpectedVolume;
  
  const contractTargetSets = contract?.targetVolumeSets || 0;
  const remainingSets = Math.max(contractTargetSets - totalExpectedVolumeSets, 0);

  const contractEnd = new Date(contract?.validUntil);

  // Manufacturers in use (from assigned projects)
  const manufacturersInUse = useMemo(() => {
    const map = new Map<string, Set<string>>();
    assignedProjects.forEach(p => {
      const tm = [p.supplier1Name, p.supplier2Name].filter(x => x && x !== "-") as string[];
      tm.forEach(m => {
        if (!map.has("Global")) map.set("Global", new Set());
        map.get("Global")!.add(m);
      });
    });
    return Array.from(map.entries()).map(([region, manufacturers]) => ({ region, manufacturers: Array.from(manufacturers) }));
  }, [assignedProjects]);

  // Chart data for consumption (Cumulative & Predictive)
  const chartData = useMemo(() => {
    // 1. Calculate future monthly demand from assigned projects based on exworksSchedule (Order Intake)
    const demandByMonth = new Map<string, number>();
    
    assignedProjects.forEach(p => {
      if (p.status === "delivered" || p.status === "sourcing_rejected") return;
      
      const assignment = (p.contractAssignments || []).find(a => a.contractId === contract?.id);
      if (!assignment || !p.exworksSchedule || !p.flangesRequiredT) return;
      
      const contractShare = assignment.tonnageAssigned / p.flangesRequiredT;
      
      p.exworksSchedule.forEach(ex => {
        // ex.month is "YYYY-MM"
        demandByMonth.set(ex.month, (demandByMonth.get(ex.month) || 0) + (ex.tonnage * contractShare));
      });
    });

    // 2. Sort months chronologically
    const sortedMonths = Array.from(demandByMonth.keys()).sort();
    
    // 3. Build cumulative timeline
    let runningTotal = 0;
    const data: any[] = [];
    
    const monthMap: Record<string, string> = lang === "en" ? {
      "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr",
      "05": "May", "06": "Jun", "07": "Jul", "08": "Aug",
      "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec"
    } : {
      "01": "Ene", "02": "Feb", "03": "Mar", "04": "Abr",
      "05": "May", "06": "Jun", "07": "Jul", "08": "Ago",
      "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dic"
    };

    sortedMonths.forEach(monthKey => {
      const demand = demandByMonth.get(monthKey) || 0;
      runningTotal += demand;
      
      const [y, m] = monthKey.split("-");
      const shortName = `${monthMap[m]} ${y.slice(2)}`; // e.g. "Ene 26"
      const fullMonth = `${monthMap[m]} ${y}`; // e.g. "Ene 2026"
      
      data.push({
        name: shortName,
        fullMonth: fullMonth,
        cumulativeConsumed: null, // We only plot predicted for this requirement
        predictedCumulative: runningTotal,
        isPrediction: true
      });
    });
    
    return data;
  }, [assignedProjects, contract?.id, lang]);

  // Derived metrics from the new cumulative chartData
  const lastDataPoint = chartData[chartData.length - 1];
  const finalPredictedVolume = lastDataPoint ? (lastDataPoint.predictedCumulative || lastDataPoint.cumulativeConsumed || 0) : 0;
  
  const estimatedDepletionPoint = chartData.find(d => (d.predictedCumulative || d.cumulativeConsumed || 0) >= (contract?.targetVolumeKg || 0));
  const depletionDate = estimatedDepletionPoint ? estimatedDepletionPoint.fullMonth : t("flanges.contracts.details.forecast.no_depletion");
  const depletionBeforeEnd = estimatedDepletionPoint ? true : false;

  const addSurcharge = async (s: any) => {
    setContract({ ...contract!, surcharges: [...(contract?.surcharges || []), s] });
    await addContractSurcharge({ data: { contractId: contract!.id, ...s } as any });
  };
  const removeSurcharge = async (id: string) => {
    setContract({ ...contract!, surcharges: (contract?.surcharges || []).filter((s: any) => s.id !== id) });
    await removeContractSurcharge({ data: { contractId: contract!.id, id } as any });
  };

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v));

  return (
    <PageShell
      title={contract?.supplierName}
      subtitle={`${contract?.id} · ${COUNTRY_NAMES[contract?.supplierCountry] || contract?.supplierCountry} · ${isDoorFrames ? "🚪 Door Frames" : "⭕ Flanges"}`}
      actions={
        <div className="flex gap-2">
          <Link to="/flanges/contracts"><Button variant="outline" className="h-9 gap-1.5 text-[13px]"><ArrowLeft className="h-4 w-4" /> {t("flanges.contracts.details.back")}</Button></Link>
          {currentTab === "projects" && (
            isEditingProjects ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingProjects(false)}>{t("flanges.contracts.details.dialog.cancel") || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveProjects}>{t("flanges.contracts.details.dialog.save") || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingProjects}><Edit className="w-4 h-4" /> {t("common.edit")}</Button>
            )
          )}
          {currentTab === "details" && (
            isEditingDetails ? (
              <>
                <Button variant="outline" className="h-9 px-4" onClick={() => setIsEditingDetails(false)}>{t("flanges.contracts.details.dialog.cancel") || "Cancel"}</Button>
                <Button className="h-9 px-4 bg-success" onClick={saveDetails}>{t("flanges.contracts.details.dialog.save") || "Save"}</Button>
              </>
            ) : (
              <Button className="h-9 gap-1.5 bg-primary" onClick={startEditingDetails}><Edit className="w-4 h-4" /> {t("common.edit")}</Button>
            )
          )}
        </div>
      }
    >
      <Tabs value={currentTab} onValueChange={setCurrentTab} className="w-full">
        <TabsList className="mb-6 bg-muted/20 p-1.5 rounded-xl">
          <TabsTrigger value="projects" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><FolderKanban className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.projects")}</TabsTrigger>
          <TabsTrigger value="details" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><Factory className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.details")}</TabsTrigger>
          <TabsTrigger value="forecast" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><BarChart3 className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.forecast")}</TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><History className="h-3.5 w-3.5" /> {t("flanges.contracts.details.tab.history")}</TabsTrigger>
        </TabsList>

        {/* ===== TAB: Assigned Projects ===== */}
        <TabsContent value="projects" className="mt-0 space-y-6">
          {/* 1. Top Section: Contract Balance & Target Volume */}
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-muted/20 to-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-semibold flex items-center gap-2">
                <Activity className="h-4.5 w-4.5 text-primary" /> {t("flanges.contracts.details.balance.title")}
              </h3>
              <span className="text-[12px] font-medium text-muted-foreground">
                {percentageUsed.toFixed(1)}{t("flanges.contracts.details.balance.pct_used")}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              <div className="bg-white/80 border border-slate-200/80 p-3.5 rounded-xl shadow-2xs">
                <span className="text-[11.5px] text-muted-foreground font-medium block mb-1">{t("flanges.contracts.details.balance.consumed")}</span>
                <span className="text-[16px] font-bold text-foreground font-mono">
                  {contractTargetSets > 0 ? (
                    <>
                      {fmt(totalConsumedSets)} sets
                      <span className="text-[11px] font-normal text-muted-foreground ml-1.5 font-sans">
                        ({fmt(totalConsumed)} kg)
                      </span>
                    </>
                  ) : (
                    `${fmt(totalConsumed)} kg`
                  )}
                </span>
              </div>
              <div className="bg-white/80 border border-slate-200/80 p-3.5 rounded-xl shadow-2xs">
                <span className="text-[11.5px] text-muted-foreground font-medium block mb-1">
                  {t("flanges.contracts.details.balance.forecast") || (lang === "es" ? "Forecast (Programa Maestro)" : "Forecast (Master Schedule)")}
                </span>
                <span className="text-[16px] font-bold text-primary font-mono">
                  {contractTargetSets > 0 ? (
                    <>
                      {fmt(predictedFutureVolumeSets)} sets
                      <span className="text-[11px] font-normal text-muted-foreground ml-1.5 font-sans">
                        ({fmt(predictedFutureVolume)} kg)
                      </span>
                    </>
                  ) : (
                    `${fmt(predictedFutureVolume)} kg`
                  )}
                </span>
              </div>
              <div className="bg-white/80 border border-slate-200/80 p-3.5 rounded-xl shadow-2xs">
                <span className="text-[11.5px] text-muted-foreground font-medium block mb-1">{t("flanges.contracts.details.balance.target")}</span>
                {isEditingProjects ? (
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Input type="number" min="0" value={draftVolume} onChange={e => setDraftVolume(e.target.value)} className="h-7 text-[12px] w-24 text-right px-2 font-mono" />
                    <select
                      value={draftVolumeUnit}
                      onChange={e => setDraftVolumeUnit(e.target.value as "sets" | "kg")}
                      className="h-7 rounded border border-input bg-background px-1 text-[11px] font-semibold cursor-pointer"
                    >
                      <option value="sets">sets</option>
                      <option value="kg">kg</option>
                    </select>
                  </div>
                ) : (
                  <span className="text-[16px] font-bold text-foreground font-mono">
                    {contractTargetSets > 0 ? (
                      <>
                        {fmt(contractTargetSets)} sets
                        {contract.targetVolumeKg > 0 && (
                          <span className="text-[11px] font-normal text-muted-foreground ml-1.5 font-sans">
                            ({fmt(contract.targetVolumeKg)} kg)
                          </span>
                        )}
                      </>
                    ) : (
                      `${fmt(contract?.targetVolumeKg || 0)} kg`
                    )}
                  </span>
                )}
              </div>
              <div className="bg-white/80 border border-slate-200/80 p-3.5 rounded-xl shadow-2xs">
                <span className="text-[11.5px] text-muted-foreground font-medium block mb-1">{t("flanges.contracts.details.balance.available")}</span>
                <span className={`text-[18px] font-bold font-mono ${percentageUsed > 90 ? "text-danger" : "text-success"}`}>
                  {contractTargetSets > 0 ? (
                    <>
                      {fmt(remainingSets)} <span className="text-xs font-normal">sets</span>
                      <span className="text-[11px] font-normal text-muted-foreground ml-1.5 font-sans">
                        ({fmt(remaining)} kg)
                      </span>
                    </>
                  ) : (
                    <>
                      {fmt(remaining)} <span className="text-xs font-normal">kg</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 w-full bg-muted/40 overflow-hidden rounded-full shadow-inner">
                <div className={`h-full rounded-full transition-all ${percentageUsed > 90 ? "bg-gradient-to-r from-danger to-danger/80" : percentageUsed > 75 ? "bg-gradient-to-r from-warning to-warning/80" : "bg-gradient-to-r from-primary to-primary-light"}`} style={{ width: `${percentageUsed}%` }} />
              </div>
            </div>
          </Card>

          {/* 2. Middle Section: Projects linked to this contract (Full Width) */}
          <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
            <div className="px-6 py-5 border-b border-muted/30">
              <h3 className="text-[16px] font-semibold flex items-center gap-2">
                <FolderKanban className="h-4.5 w-4.5 text-primary" /> {t("flanges.contracts.details.projects.title")}
              </h3>
              <p className="text-[13px] text-muted-foreground mt-1">{t("flanges.contracts.details.projects.subtitle")}</p>
            </div>
            
            {/* Visualización: Desglose de Proyectos Asignados */}
            <div className="px-6 py-6 border-b border-muted/20 bg-muted/5">
              <p className="text-[12px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("flanges.contracts.details.projects.breakdown")}</p>
              <div className="h-8 w-full bg-muted/30 rounded-full flex overflow-hidden shadow-inner relative">
                {assignedProjects.map((p, idx) => {
                  const assignment = (p.contractAssignments || []).find(a => a.contractId === contract?.id);
                  const tonnage = assignment?.tonnageAssigned || 0;
                  const pct = (tonnage / (contract?.targetVolumeKg || 1)) * 100;
                  if (pct === 0) return null;
                  return (
                    <div 
                      key={p.id}
                      className="h-full border-r border-white/20 transition-all hover:brightness-110 flex items-center justify-center overflow-hidden"
                      style={{ width: `${pct}%`, backgroundColor: PROJECT_COLORS[idx % PROJECT_COLORS.length] }}
                      title={`${p.name}: ${pct.toFixed(1)}% (${fmt(tonnage)}t)`}
                    >
                      {pct > 5 && <span className="text-[10px] font-bold text-white mix-blend-overlay">{pct.toFixed(1)}%</span>}
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-4 mt-4">
                {assignedProjects.filter(p => {
                   const assignment = (p.contractAssignments || []).find(a => a.contractId === contract?.id);
                   return (assignment?.tonnageAssigned || 0) > 0;
                }).map((p, idx) => {
                  const assignment = (p.contractAssignments || []).find(a => a.contractId === contract?.id);
                  const tonnage = assignment?.tonnageAssigned || 0;
                  return (
                    <div key={p.id} className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                      <span className="h-3 w-3 rounded-full shadow-sm" style={{ backgroundColor: PROJECT_COLORS[idx % PROJECT_COLORS.length] }} />
                      <span className="font-medium text-foreground">{p.name}</span>
                      <span className="text-[11px]">({fmt(tonnage)}t)</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="bg-muted/10 border-b border-muted/30">
                  <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-6 py-4 font-semibold">{t("flanges.contracts.details.projects.table.project")}</th>
                    <th className="px-4 py-4 font-semibold">{t("flanges.contracts.details.projects.table.status")}</th>
                    <th className="px-4 py-4 font-semibold">{t("flanges.contracts.details.projects.table.country")}</th>
                    <th className="px-4 py-4 font-semibold text-right">{t("flanges.contracts.details.projects.table.tons")}</th>
                    <th className="px-4 py-4 font-semibold text-right">{t("flanges.contracts.details.projects.table.pct")}</th>
                    <th className="px-6 py-4 font-semibold">{t("flanges.contracts.details.projects.table.consumption")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-muted/20">
                  {assignedProjects.map(p => {
                    const assignment = (p.contractAssignments || []).find(a => a.contractId === contract?.id);
                    const tonnage = assignment?.tonnageAssigned || 0;
                    const pct = (tonnage / (contract?.targetVolumeKg || 1)) * 100;
                    return (
                      <tr key={p.id} className="hover:bg-muted/5 transition-colors">
                        <td className="px-6 py-4">
                          <div className="font-semibold text-[14px] text-foreground">{p.name}</div>
                          <div className="text-[12px] text-muted-foreground mt-0.5">{p.id} · {p.customer}</div>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide border ${(PROJECT_STATUS_COLORS as any)[p.status]}`}>
                            {PROJECT_STATUS_LABELS[p.status as keyof typeof PROJECT_STATUS_LABELS] || p.status}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-muted-foreground font-medium">{COUNTRY_NAMES[p.country] || p.country}</td>
                        <td className="px-4 py-4 text-right font-medium font-mono">{fmt(tonnage)}t</td>
                        <td className="px-4 py-4 text-right font-mono text-muted-foreground">{pct.toFixed(1)}%</td>
                        <td className="px-6 py-4">
                          <div className="w-full max-w-[100px]">
                            <div className="h-2 w-full bg-muted/40 overflow-hidden rounded-full shadow-inner">
                              <div className="h-full bg-gradient-to-r from-primary to-primary-light rounded-full" style={{ width: `${Math.min(pct, 100)}%` }} />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {assignedProjects.length === 0 && (
                    <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">{t("flanges.contracts.details.projects.table_empty")}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* 3. Bottom Section: Manufacturers in use & Allowed Logistics (Full Width) */}
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white flex flex-col">
            <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4.5 w-4.5 text-primary" /> {t("flanges.contracts.details.destinationMfrs")}</h3>
                
                <div className="flex-1">
                  <h4 className="text-[11px] font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{t("flanges.contracts.details.regions.in_use")}</h4>
                  {manufacturersInUse.length > 0 ? manufacturersInUse.map(r => (
                    <div key={r.region} className="mb-4 bg-muted/10 p-3 rounded-xl border border-muted/20">
                      <p className="text-[13px] font-semibold text-foreground flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5 text-primary/70" /> {r.region}</p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {r.manufacturers.map(mId => {
                          const tm = loaderManufacturers.find((x: any) => x.id === mId);
                          return <span key={mId} className="px-2 py-1 rounded-md bg-white border border-border text-[11.5px] font-medium shadow-sm">{tm ? tm.name : mId}</span>;
                        })}
                      </div>
                    </div>
                  )) : <p className="text-[13px] text-muted-foreground italic">{t("flanges.contracts.details.projects.empty")}</p>}
                </div>

                <div className="mt-4 pt-4 border-t border-muted/30 bg-primary/5 -mx-6 -mb-6 p-6 rounded-b-2xl">
                  <h4 className="text-[11px] font-semibold text-primary mb-3 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle className="h-3.5 w-3.5" /> {t("flanges.contracts.details.regions.allowed")}
                  </h4>
                  {isEditingProjects ? (
                    <div className="space-y-4">
                      {/* Incoterm Scope Selector */}
                      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs space-y-3">
                        <Label className="text-[12.5px] font-bold text-foreground block">
                          {t("flanges.contracts.new.incotermScope")}
                        </Label>
                        <div className="grid grid-cols-3 gap-2.5">
                          <button
                            type="button"
                            onClick={() => setDraftIncotermScope("global")}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              draftIncotermScope === "global" 
                                ? "border-primary bg-primary/5 text-primary-dark ring-1 ring-primary/30 shadow-xs" 
                                : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[12px] font-bold">{t("flanges.contracts.new.scopeGlobal")}</span>
                              {draftIncotermScope === "global" && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{t("flanges.contracts.new.scopeGlobalDesc")}</p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDraftIncotermScope("region")}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              draftIncotermScope === "region" 
                                ? "border-primary bg-primary/5 text-primary-dark ring-1 ring-primary/30 shadow-xs" 
                                : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[12px] font-bold">{t("flanges.contracts.new.scopeRegion")}</span>
                              {draftIncotermScope === "region" && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{t("flanges.contracts.new.scopeRegionDesc")}</p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDraftIncotermScope("manufacturer")}
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              draftIncotermScope === "manufacturer" 
                                ? "border-primary bg-primary/5 text-primary-dark ring-1 ring-primary/30 shadow-xs" 
                                : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[12px] font-bold">{t("flanges.contracts.new.scopeManufacturer")}</span>
                              {draftIncotermScope === "manufacturer" && <span className="w-2 h-2 rounded-full bg-primary shrink-0" />}
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{t("flanges.contracts.new.scopeManufacturerDesc")}</p>
                          </button>
                        </div>

                        {draftIncotermScope === "global" ? (
                          <div className="space-y-1 pt-1 max-w-xs">
                            <Label className="text-[11.5px] font-semibold text-muted-foreground">{lang === "es" ? "Incoterm General" : "General Incoterm"}</Label>
                            <select 
                              value={draftGlobalIncoterm} 
                              onChange={e => setDraftGlobalIncoterm(e.target.value)} 
                              className="h-8.5 w-full rounded-md border border-input bg-background px-2.5 text-[12.5px] font-medium focus:ring-1 focus:ring-primary/30"
                            >
                              {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                            </select>
                            <p className="text-[10.5px] font-medium pt-0.5">
                              {incotermIncludesFreight(draftGlobalIncoterm) ? (
                                <span className="text-emerald-700 font-semibold">✓ {t("flanges.contracts.logistics.incotermIncludesFreight").replace("{incoterm}", draftGlobalIncoterm)}</span>
                              ) : (
                                <span className="text-amber-700 font-semibold">⚠ {t("flanges.contracts.logistics.incotermExcludesFreight").replace("{incoterm}", draftGlobalIncoterm)}</span>
                              )}
                            </p>
                          </div>
                        ) : draftIncotermScope === "region" ? (
                          <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg text-[11px] text-slate-600 flex items-center gap-2">
                            <span>ℹ️</span>
                            <span>{t("flanges.contracts.new.scopeRegionDesc")}. Aparecerá un selector en la cabecera de cada región.</span>
                          </div>
                        ) : (
                          <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg text-[11px] text-slate-600 flex items-center gap-2">
                            <span>ℹ️</span>
                            <span>{t("flanges.contracts.new.scopeManufacturerDesc")}. Aparecerá un selector junto a cada fabricante.</span>
                          </div>
                        )}
                      </div>

                      {/* Add region selector */}
                      <select onChange={e => {
                        const val = e.target.value;
                        if (!val) return;
                        const id = Math.random().toString(36).substr(2, 9);
                        setDraftRegionalMatrix(prev => ({
                          ...prev,
                          [id]: {
                            regionName: val,
                            countries: [],
                            selectedMfrs: [],
                            routes: [],
                            mfrRoutes: {},
                            pricingBlocks: [{ currency: (contract as any)?.primaryCurrency || "EUR", d5_exw: "", d5_dap: "", d5_56_exw: "", d5_56_dap: "", d_gt56_exw: "", d_gt56_dap: "" }],
                          },
                        }));
                        e.target.value = "";
                      }} className="w-full h-9 rounded-md border border-border bg-white px-3 text-[12px] text-muted-foreground shadow-sm">
                        <option value="">{t("flanges.contracts.new.addRegion")}</option>
                        {Array.from(new Set(loaderManufacturers.map((m: any) => m.region || "Global"))).map((r: any) => <option key={r} value={r}>{r}</option>)}
                      </select>

                      <div className="space-y-4">
                        {Object.entries(draftRegionalMatrix).map(([r, pricing]) => (
                          <div key={r} className="p-4 bg-white rounded-xl border border-primary/20 shadow-sm">
                            {/* Region header: name + delete */}
                            <div className="flex justify-between items-center mb-4">
                              <div className="flex items-center gap-2">
                                <Globe2 className="h-4 w-4 text-primary" />
                                <span className="text-[14px] font-bold text-primary-dark">{pricing.regionName}</span>
                                {draftIncotermScope === "region" && (
                                  <div className="flex items-center gap-1.5 ml-2 bg-slate-50 border border-slate-200/90 rounded-md px-2 py-0.5 shadow-2xs">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{t("flanges.contracts.logistics.regionalIncoterm")}:</span>
                                    <select 
                                      value={pricing.incoterm || draftGlobalIncoterm || "FCA"}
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
                              <button onClick={() => {
                                const next = { ...draftRegionalMatrix };
                                delete next[r];
                                setDraftRegionalMatrix(next);
                              }} className="text-[11px] text-danger hover:underline">{t("common.delete") || "Remove"}</button>
                            </div>

                            {/* Tower Manufacturers & Transit Routes */}
                            <div className="mt-2 pt-3 border-t border-border/60">
                              {(() => {
                                const allFactoriesInRegion = (loaderManufacturers || []).filter((m: any) => isManufacturerInRegion(m, pricing.regionName));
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
                                                  {draftIncotermScope === "manufacturer" && (
                                                    <div className="flex items-center gap-1.5 bg-white border border-slate-200/90 rounded-md px-2 py-0.5 shadow-2xs">
                                                      <span className="text-[9.5px] font-bold uppercase tracking-wider text-muted-foreground">{t("flanges.contracts.logistics.mfrIncoterm")}:</span>
                                                      <select 
                                                        value={pricing.mfrIncoterms?.[mfrKey] || pricing.incoterm || draftGlobalIncoterm || "FCA"}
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
                                                    const fabWeeks = Number(contract.productionTimeWeeks) || 0;
                                                    const totalLeadTime = fabWeeks + transitWeeks;

                                                    return (
                                                      <div key={rt.id} className="flex flex-col w-full gap-2 p-2 bg-white rounded-lg border border-slate-200 shadow-sm hover:border-primary/40 transition-all">
                                                        <div className="flex items-center gap-2">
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
                                                            className="h-7 w-[64px] shrink-0 text-[11.5px] bg-slate-50 border border-slate-200 rounded px-1 text-slate-700 font-semibold cursor-pointer outline-none"
                                                          >
                                                            <option value="Sea">{t("flanges.contracts.logistics.mode.sea") || "Sea"}</option>
                                                            <option value="Road">{t("flanges.contracts.logistics.mode.road") || "Road"}</option>
                                                            <option value="Train">{t("flanges.contracts.logistics.mode.train") || "Train"}</option>
                                                            <option value="Air">{t("flanges.contracts.logistics.mode.air") || "Air"}</option>
                                                          </select>

                                                          <div className="h-4 w-px bg-slate-200 shrink-0" />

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
                                                        </div>

                                                        {/* Right Section: Transit + Freight + Total LT + Delete */}
                                                        <div className="flex items-center gap-2 flex-wrap shrink-0">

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
                                                            draftIncotermScope === "manufacturer"
                                                              ? (pricing.mfrIncoterms?.[mfrKey] || pricing.incoterm || draftGlobalIncoterm || "FCA")
                                                              : draftIncotermScope === "region"
                                                                ? (pricing.incoterm || draftGlobalIncoterm || "FCA")
                                                                : (draftGlobalIncoterm || "FCA")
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
                                                                  value={rt.currency || (contract as any)?.primaryCurrency || "EUR"}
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
                  ) : (
                    <>
                      {Object.values(
                        ((contract as any)?.allowedManufacturers || []).reduce((acc: any, am: any) => {
                          const region = am.region || "Global";
                          const countriesKey = am.countries && am.countries.length > 0 ? [...am.countries].sort().join(",") : "All";
                          const key = `${region}:::${countriesKey}`;
                          if (!acc[key]) acc[key] = { region, countries: am.countries || [], mfrs: [] };
                          acc[key].mfrs.push(am);
                          return acc;
                        }, {})
                      ).map((group: any, idx: number) => (
                        <div key={idx} className="mb-4">
                          <div className="mb-2">
                            <p className="text-[12px] font-bold text-primary-dark">{group.region}</p>
                            {group.countries && group.countries.length > 0 && (
                              <div className="flex flex-wrap gap-1 items-center mt-1">
                                <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider mr-1">{t("flanges.contracts.logistics.countries")}:</span>
                                {group.countries.map((c: string) => (
                                  <Badge key={c} variant="secondary" className="text-[9px] py-0 px-1 bg-muted/40">{c}</Badge>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col gap-2">
                            {group.mfrs.map((m: any, mIdx: number) => (
                              <div key={`${m.manufacturerId}-${mIdx}`} className="p-3 rounded-xl border border-primary/20 bg-white shadow-sm">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-[13px] text-primary-dark">{m.manufacturerId}</span>
                                  {m.incoterm && (
                                    <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-medium">
                                      {m.incoterm}
                                    </Badge>
                                  )}
                                </div>
                                {m.routes && m.routes.length > 0 && (
                                  <div className="mt-2.5 pt-2 border-t border-border/50">
                                    <div className="flex justify-between items-center mb-1.5">
                                      <span className="text-[11px] text-muted-foreground font-semibold block">{t("flanges.contracts.logistics.title")}:</span>
                                      <span className="text-[10px] text-slate-500 font-normal">{t("flanges.contracts.logistics.fabTimeShort")}: {contract.productionTimeWeeks || 0} {t("flanges.contracts.logistics.weeksUnit")}</span>
                                    </div>
                                    <div className="flex flex-col gap-1.5">
                                      {m.routes.map((rt: any, i: number) => {
                                        const transitW = Number(rt.weeks || rt.transitTimeWeeks) || 0;
                                        const fabW = Number(contract.productionTimeWeeks) || 0;
                                        const totalW = fabW + transitW;
                                        return (
                                          <div key={i} className="flex justify-between items-center text-[11px] bg-slate-50/70 p-1.5 rounded-lg border border-slate-100">
                                            <span className="text-muted-foreground font-medium">
                                              {rt.mode} - {rt.name || t("flanges.contracts.logistics.defaultRouteName")}
                                            </span>
                                            <div className="flex items-center gap-2">
                                              {rt.cost !== undefined && rt.cost !== "" && Number(rt.cost) > 0 ? (
                                                <span className="text-muted-foreground text-[10.5px]">{t("flanges.contracts.logistics.freightLabel")} <strong className="text-foreground">{rt.cost} {rt.currency === "USD" ? "$/kg" : rt.currency === "CNY" || rt.currency === "RMB" ? "¥/kg" : rt.currency === "INR" ? "₹/kg" : (m.freightCurrency === "USD" ? "$/kg" : m.freightCurrency === "CNY" || m.freightCurrency === "RMB" ? "¥/kg" : m.freightCurrency === "INR" ? "₹/kg" : "€/kg")}</strong></span>
                                              ) : incotermIncludesFreight(m.incoterm || (contract as any)?.globalIncoterm || contract?.incoterm || "DAP") ? (
                                                <span className="text-[10px] bg-emerald-50 text-emerald-700 font-medium px-1.5 py-0.5 rounded border border-emerald-200">
                                                  {t("flanges.contracts.logistics.freightInc")} ({m.incoterm || (contract as any)?.globalIncoterm || contract?.incoterm || "DAP"})
                                                </span>
                                              ) : null}
                                              <span className="text-[10px] bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded border border-blue-200">
                                                {t("flanges.contracts.logistics.totalLT")}: {totalW} {t("flanges.contracts.logistics.weeksUnit")} ({fabW}w {t("flanges.contracts.logistics.fabTimeShort").toLowerCase().slice(0, 3)} + {transitW}w {t("flanges.contracts.logistics.transTimeShort").toLowerCase().slice(0, 3)})
                                              </span>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </Card>
        </TabsContent>

        
        <TabsContent value="details" className="mt-0">
          <div className="flex flex-col gap-6 transition-all">

            {/* General */}
            <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
              <h3 className="text-[15px] font-semibold mb-4 flex items-center gap-2"><Factory className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.general.title")}</h3>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-y-4 gap-x-6">
                <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.general.status")}</p><Badge variant={contract?.status === "active" ? "default" : "outline"} className="mt-1 uppercase text-[10px]">{t(`flanges.contracts.status.${contract?.status}` as any)}</Badge></div>
                <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.general.lead_time")}</p><p className="mt-1 font-medium">{((contract as any)?.leadTimeDays) || "-"} {t("flanges.contracts.details.general.days")}</p></div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Calendar className="h-3 w-3" /> {t("flanges.contracts.details.general.validity")}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidFrom} onChange={e => setDraftValidFrom(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                      <span className="text-muted-foreground">→</span>
                      <Input type="text" placeholder="DD/MM/YYYY" value={draftValidUntil} onChange={e => setDraftValidUntil(e.target.value)} className="h-7 w-24 text-[11px] px-2" />
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{contract.validFrom.includes("-") ? `${contract.validFrom.split("-")[2]}/${contract.validFrom.split("-")[1]}/${contract.validFrom.split("-")[0]}` : contract.validFrom} → {contract.validUntil.includes("-") ? `${contract.validUntil.split("-")[2]}/${contract.validUntil.split("-")[1]}/${contract.validUntil.split("-")[0]}` : contract.validUntil}</p>
                  )}
                </div>
                
                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Clock className="h-3 w-3" /> {t("flanges.contracts.details.general.lead_time")}</p>
                  {isEditingDetails ? (
                    <div className="flex items-center gap-1 mt-1">
                      <Input type="number" min="0" value={draftLeadTime} onChange={e => setDraftLeadTime(e.target.value)} className="h-7 w-16 text-[11px] px-2 text-right" />
                      <span className="text-[11px] text-muted-foreground">{t("flanges.contracts.details.general.days")}</span>
                    </div>
                  ) : (
                    <p className="mt-1 font-medium text-[13px]">{(contract as any)?.leadTimeDays} {t("flanges.contracts.details.general.days")}</p>
                  )}
                </div>

                <div>
                  <p className="text-[12px] text-muted-foreground flex items-center gap-1"><Coins className="h-3 w-3" /> {t("flanges.contracts.details.currencies.title")}</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(isEditingDetails 
                      ? Array.from(new Set(draftCurrencies.flatMap(tier => (tier.prices || []).map(p => p.currency).filter(Boolean))))
                      : Array.from(new Set((contract.currencies || []).map((c: any) => c.currency)))
                    ).map((cur, i) => (
                      <Badge key={i} variant="secondary" className="px-2 py-0.5 text-[11px] font-medium bg-primary/10 text-primary border border-primary/20">{cur}</Badge>
                    ))}
                  </div>
                </div>

                <div className="col-span-2 md:col-span-5 pt-4 border-t border-muted/20">
                  <div className="bg-muted/10 p-3 rounded-lg border border-border">
                    <p className="text-[11px] text-muted-foreground mb-1.5">{t("flanges.contracts.details.general.grades")}</p>
                    {isEditingDetails ? (
                      <div className="flex flex-col gap-2">
                        <Input 
                          placeholder="Press enter to add..." 
                          value={newGradeInput} 
                          onChange={e => setNewGradeInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' && newGradeInput.trim()) {
                              e.preventDefault();
                              const g = newGradeInput.trim().toUpperCase();
                              if (!draftSteelGrades.includes(g)) setDraftSteelGrades([...draftSteelGrades, g]);
                              setNewGradeInput("");
                            }
                          }}
                          className="h-7 text-[11px] px-2 bg-white" 
                        />
                        <div className="flex flex-wrap gap-1">
                          {draftSteelGrades.map((g: string) => (
                            <Badge key={g} variant="secondary" className="text-[10px] py-0.5">{g}<button onClick={() => setDraftSteelGrades(draftSteelGrades.filter((x: string) => x !== g))} className="ml-1 leading-none hover:text-danger">×</button></Badge>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {contract.flangeTypes?.map((g: string) => (
                          <span key={g} className="px-1.5 py-0.5 bg-primary/10 text-primary-dark rounded text-[10px] font-medium">{g}</span>
                        )) || <span className="text-[11px] italic text-muted-foreground">N/A</span>}
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </Card>

            {/* Tables Container */}
            <div className="col-span-full space-y-6">
              {/* Base Prices */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.basePrices.title")}</h3>
                  {isEditingDetails && (
                    <div className="flex items-center gap-1.5">
                      <Button 
                        type="button" 
                        variant="outline" 
                        onClick={() => {
                          const existingBaseTiers = draftCurrencies.filter((c: any) => c.type === "Base Price" && (c.thresholdSets || c.tierLabel?.includes("Tier")));
                          if (existingBaseTiers.length === 0) {
                            setDraftCurrencies([
                              ...draftCurrencies,
                              { type: "Base Price", conditions: "Initial 100 sets", thresholdSets: 100, tierLabel: "Tier 1 (≤ 100 sets)", prices: [{ amount: "", currency: "EUR", applicableCountries: [] }] },
                              { type: "Base Price", conditions: "Remaining volume (> 100 sets)", thresholdSets: undefined, tierLabel: "Tier 2 (> 100 sets)", prices: [{ amount: "", currency: "EUR", applicableCountries: [] }] }
                            ]);
                          } else {
                            const boundedTiers = existingBaseTiers.filter((c: any) => c.thresholdSets !== null && c.thresholdSets !== undefined && Number(c.thresholdSets) > 0);
                            const lastT = boundedTiers.length > 0 ? Number(boundedTiers[boundedTiers.length - 1].thresholdSets) : 100;
                            const nextT = lastT + 100;
                            const n = existingBaseTiers.length;

                            const finalTierIndex = draftCurrencies.findIndex((c: any) => c.type === "Base Price" && (!c.thresholdSets || c.thresholdSets === null));
                            if (finalTierIndex !== -1) {
                              const updated = [...draftCurrencies];
                              updated[finalTierIndex] = {
                                ...updated[finalTierIndex],
                                thresholdSets: nextT,
                                tierLabel: `Tier ${n} (${lastT} - ${nextT} sets)`,
                                conditions: `Volume ${lastT} - ${nextT} sets`
                              };
                              updated.push({
                                type: "Base Price",
                                conditions: `Remaining volume (> ${nextT} sets)`,
                                thresholdSets: undefined,
                                tierLabel: `Tier ${n + 1} (> ${nextT} sets)`,
                                prices: [{ amount: "", currency: "EUR", applicableCountries: [] }]
                              });
                              setDraftCurrencies(updated);
                            }
                          }
                        }} 
                        className="h-7 text-[11px] px-2.5 text-primary border-primary/30 hover:bg-primary/5 cursor-pointer"
                      >
                        <Layers className="w-3 h-3 mr-1" /> + Add Volume Tier
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setDraftCurrencies([...draftCurrencies, { type: "Base Price", conditions: "Base Price", prices: [{ amount: "", currency: "EUR", applicableCountries: [] }] }])} className="h-7 text-[11px] px-3 cursor-pointer">
                        <Plus className="w-3 h-3 mr-1" /> Add Condition
                      </Button>
                    </div>
                  )}
                </div>

                {/* Volume Tier Consumption Tracker */}
                {!isEditingDetails && (() => {
                  const totalSets = dynamicConsumedSets || contract.consumedVolumeSets || 0;
                  const allBaseTiers = (contract.currencies || []).filter((c: any) => 
                    c.type === "Base Price" && (c.thresholdSets !== undefined || c.tierLabel?.includes("Tier"))
                  );
                  // Deduplicate by thresholdSets so multiple regional prices in the same tier don't duplicate progress steps
                  const uniqueBoundedThresholds = Array.from(new Set(
                    allBaseTiers
                      .filter((c: any) => c.thresholdSets !== null && c.thresholdSets !== undefined && Number(c.thresholdSets) > 0)
                      .map((c: any) => Number(c.thresholdSets))
                  )).sort((a, b) => a - b);

                  const boundedTiers = uniqueBoundedThresholds.map((t, idx) => {
                    const sample = allBaseTiers.find((c: any) => Number(c.thresholdSets) === t);
                    return {
                      thresholdSets: t,
                      tierLabel: sample?.tierLabel || `Tier ${idx + 1} (≤ ${t} sets)`,
                      basePrice: sample?.basePrice,
                      currency: sample?.currency
                    };
                  });
                  const finalTier = allBaseTiers.find((c: any) => !c.thresholdSets || c.thresholdSets === null);

                  if (boundedTiers.length === 0) return null;

                  const allTiers = [...boundedTiers, ...(finalTier ? [finalTier] : [])];

                  let activeTierIndex = allTiers.length - 1;
                  for (let i = 0; i < boundedTiers.length; i++) {
                    if (totalSets < Number(boundedTiers[i].thresholdSets)) {
                      activeTierIndex = i;
                      break;
                    }
                  }

                  const activeTier = allTiers[activeTierIndex];
                  const isFinalActive = activeTierIndex === allTiers.length - 1;
                  const maxThreshold = Number(boundedTiers[boundedTiers.length - 1].thresholdSets);
                  const progressPct = Math.min(100, Math.round((totalSets / maxThreshold) * 100));

                  const nextThreshold = !isFinalActive ? Number(boundedTiers[activeTierIndex].thresholdSets) : 0;
                  const remainingSets = !isFinalActive ? nextThreshold - totalSets : 0;

                  return (
                    <div className="mb-5 p-4 rounded-xl border border-primary/20 bg-linear-to-r from-primary/[0.03] to-muted/20 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                            <Layers className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-[13px] font-bold text-foreground">
                                {t("flanges.contracts.pricing.consumedTracker") || "Progreso de Consumo por Tramos"}
                              </h4>
                              <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white font-bold text-[10px] px-2 py-0.5">
                                ● Tramo {activeTierIndex + 1} Activo ({activeTier?.basePrice} {activeTier?.currency}/{isDoorFrames ? "set" : "kg"})
                              </Badge>
                              <Badge variant="outline" className="text-[10px] text-muted-foreground border-border font-medium">
                                {allTiers.length} Tramos Configurados
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {!isFinalActive 
                                ? `${remainingSets} sets restantes para cambiar a Tramo ${activeTierIndex + 2} (límite ${nextThreshold} sets)`
                                : `Último tramo activo (${totalSets - maxThreshold} sets consumidos en este tramo)`}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="font-mono text-[14px] font-bold text-foreground">
                            {totalSets} <span className="text-[12px] font-normal text-muted-foreground">/ {maxThreshold} sets</span>
                          </span>
                          <p className="text-[11px] text-muted-foreground font-medium">
                            {progressPct}% del volumen escalonado alcanzado
                          </p>
                        </div>
                      </div>

                      {/* Visual progress bar */}
                      <div className="space-y-1">
                        <div className="h-2.5 w-full bg-muted/60 rounded-full overflow-hidden flex border border-border/50">
                          <div 
                            className={`h-full transition-all duration-500 rounded-full ${isFinalActive ? "bg-emerald-500" : "bg-primary"}`} 
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-muted-foreground font-mono flex-wrap gap-1">
                          <span>0 sets</span>
                          {boundedTiers.map((bt: any, bIdx: number) => (
                            <span 
                              key={bIdx} 
                              className={bIdx === activeTierIndex ? "font-bold text-primary" : ""}
                            >
                              {bt.thresholdSets} sets (Límite T{bIdx + 1})
                            </span>
                          ))}
                          {finalTier && (
                            <span className={isFinalActive ? "font-bold text-emerald-600" : ""}>
                              &gt; {maxThreshold} sets (T{allTiers.length})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="overflow-x-auto -mx-6 px-6">
                  <table className="w-full text-[13px] min-w-[880px]">
                    <thead className="bg-muted/40">
                      <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                        <th className="px-3 py-2.5 font-semibold w-[160px]">{t("flanges.contracts.details.basePrices.type")}</th>
                        <th className="px-3 py-2.5 font-semibold w-[110px]">{isDoorFrames ? (lang === "es" ? "Componente" : "Component") : (lang === "es" ? "Diámetro" : "Diameter")}</th>
                        <th className="px-3 py-2.5 font-semibold w-[220px]">{t("flanges.contracts.details.basePrices.condition")}</th>
                        <th className="px-3 py-2.5 font-semibold min-w-[440px]">{lang === "es" ? "Precios y Monedas por Región / Países" : "Prices & Currencies by Region / Countries"}</th>
                        {isEditingDetails && <th className="px-2 py-2.5 w-10"></th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {isEditingDetails ? (
                        draftCurrencies.map((tier: TierGroup, tierIdx: number) => (
                          <tr key={tierIdx} className="hover:bg-muted/5 transition-colors">
                            <td className="px-3 py-3 align-top">
                              <div className="space-y-1.5">
                                <select 
                                  value={tier.type} 
                                  onChange={e => {
                                    const updated = [...draftCurrencies];
                                    updated[tierIdx].type = e.target.value;
                                    updated[tierIdx].conditions = e.target.value !== "Custom..." ? e.target.value : "";
                                    setDraftCurrencies(updated);
                                  }} 
                                  className="h-8 w-full rounded-md border border-input bg-muted/10 px-2 text-[11.5px] font-medium focus:ring-1 focus:ring-primary/30"
                                >
                                  {["Base Price", "Thickness", "Weight", "Length", "Z-Testing", "Base Metal Surcharge", "Alloy Surcharge", "Quality Grade", "Custom..."].map(cond => (
                                    <option key={cond} value={cond}>{cond}</option>
                                  ))}
                                </select>
                                {tier.tierLabel && (
                                  <Badge variant="secondary" className="text-[10px] font-bold px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 whitespace-nowrap block truncate">
                                    {tier.tierLabel}
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3 align-top whitespace-nowrap pt-3">
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                {isDoorFrames ? (lang === "es" ? "Marcos (Todos)" : "Door Frames (All)") : formatDiameterRange(tier.minDiameter, tier.maxDiameter)}
                              </span>
                            </td>
                            <td className="px-3 py-3 align-top">
                              <div className="space-y-1.5">
                                <Input 
                                  placeholder={lang === "es" ? "Condiciones / Detalle" : "Conditions / Details"} 
                                  value={tier.conditions} 
                                  onChange={e => {
                                    const updated = [...draftCurrencies];
                                    updated[tierIdx].conditions = e.target.value;
                                    setDraftCurrencies(updated);
                                  }} 
                                  className="h-8 w-full text-[12px] px-2.5 bg-white shadow-2xs" 
                                />
                                {Boolean(tier.thresholdSets) && (
                                  <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-50 border border-slate-200 text-slate-600">
                                    <span className="text-[10px] font-bold uppercase text-muted-foreground">{lang === "es" ? "Límite:" : "Limit:"}</span>
                                    <Input 
                                      type="number" 
                                      value={tier.thresholdSets} 
                                      onChange={e => {
                                        const updated = [...draftCurrencies];
                                        updated[tierIdx].thresholdSets = Number(e.target.value);
                                        updated[tierIdx].tierLabel = `Tier 1 (≤ ${e.target.value} sets)`;
                                        setDraftCurrencies(updated);
                                      }} 
                                      className="h-6 w-16 text-[11px] px-1 text-center font-bold bg-white" 
                                    />
                                    <span className="text-[10.5px] font-semibold text-muted-foreground">sets</span>
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3 align-top">
                              <div className="space-y-2">
                                {(tier.prices || []).map((p, pIdx) => (
                                  <div key={pIdx} className="flex items-center gap-2 p-1.5 rounded-lg bg-slate-50/90 border border-slate-200/80 hover:bg-slate-50 transition-colors">
                                    <div className="w-24 shrink-0">
                                      <Input 
                                        type="number" 
                                        step="any" 
                                        placeholder="0.00" 
                                        value={p.amount} 
                                        onChange={e => updatePriceInTier(tierIdx, pIdx, 'amount', e.target.value)} 
                                        className="h-8 text-[12px] font-semibold text-right bg-white shadow-2xs" 
                                      />
                                    </div>
                                    <select 
                                      value={p.currency} 
                                      onChange={e => updatePriceInTier(tierIdx, pIdx, 'currency', e.target.value)} 
                                      className="h-8 w-22 shrink-0 rounded-md border border-input bg-white px-1.5 text-[12px] font-bold cursor-pointer"
                                    >
                                      <option value="EUR">{isDoorFrames ? "€/set" : "€/kg"}</option>
                                      <option value="USD">{isDoorFrames ? "$/set" : "$/kg"}</option>
                                      <option value="CNY">{isDoorFrames ? "¥/set" : "¥/kg"}</option>
                                      <option value="INR">{isDoorFrames ? "₹/set" : "₹/kg"}</option>
                                    </select>
                                    <div className="flex-1 min-w-[160px]">
                                      <CountrySelectorPopover
                                        selectedCountries={p.applicableCountries || []}
                                        onChange={next => updatePriceInTier(tierIdx, pIdx, 'applicableCountries', next)}
                                        lang={lang}
                                      />
                                    </div>
                                    {(tier.prices || []).length > 1 && (
                                      <button 
                                        type="button" 
                                        onClick={() => removePriceFromTier(tierIdx, pIdx)}
                                        className="text-muted-foreground hover:text-danger hover:bg-danger/10 p-1.5 rounded-md transition-colors shrink-0"
                                        title={lang === "es" ? "Eliminar esta moneda/país" : "Remove this currency/country"}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ))}

                                <button
                                  type="button"
                                  onClick={() => addPriceToTier(tierIdx)}
                                  className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-primary hover:text-primary-dark hover:underline pt-0.5 px-1 cursor-pointer transition-colors"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  {lang === "es" ? "+ Agregar moneda / país a este tramo" : "+ Add currency / country to this tier"}
                                </button>
                              </div>
                            </td>
                            <td className="px-2 py-3 align-top text-right pt-4">
                              <button 
                                type="button"
                                onClick={() => setDraftCurrencies(draftCurrencies.filter((_, idx) => idx !== tierIdx))} 
                                className="text-muted-foreground hover:text-danger hover:bg-danger/10 p-1.5 rounded-md transition-colors"
                                title={lang === "es" ? "Eliminar este tramo completo" : "Delete this entire tier"}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        groupContractCurrencies(contract.currencies || []).map((tier: TierGroup, i: number) => {
                          const totalSets = dynamicConsumedSets || contract.consumedVolumeSets || 0;
                          const allBaseTiers = groupContractCurrencies(contract.currencies || []).filter((c: any) => 
                            c.type === "Base Price" && (c.thresholdSets !== undefined || c.tierLabel?.includes("Tier"))
                          );
                          const boundedTiers = allBaseTiers
                            .filter((c: any) => c.thresholdSets !== null && c.thresholdSets !== undefined && Number(c.thresholdSets) > 0)
                            .sort((a: any, b: any) => Number(a.thresholdSets) - Number(b.thresholdSets));
                          const finalTier = allBaseTiers.find((c: any) => !c.thresholdSets || c.thresholdSets === null);
                          const allTiers = [...boundedTiers, ...(finalTier ? [finalTier] : [])];

                          let activeTierIndex = allTiers.length - 1;
                          for (let t = 0; t < boundedTiers.length; t++) {
                            if (totalSets < Number(boundedTiers[t].thresholdSets)) {
                              activeTierIndex = t;
                              break;
                            }
                          }

                          const tierIndex = allTiers.findIndex((t: any) => 
                            (tier.id && t.id === tier.id) || 
                            (tier.thresholdSets && t.thresholdSets === tier.thresholdSets) || 
                            (!tier.thresholdSets && !t.thresholdSets && tier.type === "Base Price")
                          );

                          const isTier = tierIndex !== -1 && allTiers.length > 1;
                          const isTierActive = isTier && tierIndex === activeTierIndex;
                          const isTierCompleted = isTier && tierIndex < activeTierIndex;
                          const isTierPending = isTier && tierIndex > activeTierIndex;

                          const typeLabel = tier.tierLabel || (tier.type === "Base Price" ? t("flanges.contracts.new.cond.base") :
                                            tier.type === "Thickness" ? t("flanges.contracts.new.cond.thickness") :
                                            tier.type === "Weight" ? t("flanges.contracts.new.cond.weight") :
                                            tier.type === "Quality Grade" ? t("flanges.contracts.new.cond.quality") :
                                            tier.type === "Custom..." ? t("flanges.contracts.new.cond.custom") :
                                            tier.type || t("flanges.contracts.new.cond.base"));

                          return (
                            <tr key={i} className={isTierActive ? "bg-primary/[0.04]" : ""}>
                              <td className="px-3 py-3.5 align-top">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <Badge variant="outline" className={`text-[10px] uppercase font-bold ${isTierActive ? "border-primary/40 text-primary bg-primary/5" : "text-foreground"}`}>
                                    {typeLabel}
                                  </Badge>
                                  {isTierActive && (
                                    <Badge className="bg-emerald-600 text-white text-[9px] px-1.5 py-0">{lang === "es" ? "Activo" : "Active"}</Badge>
                                  )}
                                  {isTierCompleted && (
                                    <Badge variant="secondary" className="text-muted-foreground text-[9px] px-1.5 py-0">{lang === "es" ? "Completado ✓" : "Completed ✓"}</Badge>
                                  )}
                                  {isTierPending && (
                                    <Badge variant="outline" className="text-muted-foreground text-[9px] px-1.5 py-0">{lang === "es" ? "Pendiente" : "Pending"}</Badge>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-3.5 align-top whitespace-nowrap">
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                  {isDoorFrames ? (lang === "es" ? "Marcos (Todos)" : "Door Frames (All)") : formatDiameterRange(tier.minDiameter, tier.maxDiameter)}
                                </span>
                              </td>
                              <td className="px-3 py-3.5 align-top font-medium uppercase text-[11px] tracking-wider text-muted-foreground">
                                {tier.conditions}
                                {tier.thresholdSets && (
                                  <span className="block text-[10px] normal-case text-muted-foreground font-mono mt-0.5">
                                    {lang === "es" ? "Límite: " : "Limit: "}{tier.thresholdSets} sets
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-3.5 align-top">
                                <div className="space-y-1.5">
                                  {(tier.prices || []).map((p, pIdx) => (
                                    <div key={pIdx} className="flex items-center gap-2 text-[12px] flex-wrap">
                                      <span className={`inline-block px-2 py-0.5 rounded font-mono font-bold text-[12px] ${
                                        p.currency === "EUR" ? "bg-blue-50 text-blue-900 border border-blue-200/60" :
                                        p.currency === "USD" ? "bg-emerald-50 text-emerald-900 border border-emerald-200/60" :
                                        "bg-amber-50 text-amber-900 border border-amber-200/60"
                                      }`}>
                                        {Number(p.amount).toFixed(2)} {p.currency === "EUR" ? (isDoorFrames ? "€/set" : "€/kg") : p.currency === "USD" ? (isDoorFrames ? "$/set" : "$/kg") : p.currency === "CNY" ? (isDoorFrames ? "¥/set" : "¥/kg") : p.currency === "INR" ? (isDoorFrames ? "₹/set" : "₹/kg") : `${p.currency}/${isDoorFrames ? "set" : "kg"}`}
                                      </span>
                                      <span className="text-muted-foreground/60 text-[11px]">→</span>
                                      <span className="text-muted-foreground font-medium text-[11.5px]">
                                        {(p.applicableCountries && p.applicableCountries.length > 0)
                                          ? p.applicableCountries.map((code: string) => COUNTRY_NAMES[code] || code).join(", ")
                                          : <span className="italic text-slate-400">{lang === "es" ? "Global (todos los países)" : "Global (all countries)"}</span>}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                      {((isEditingDetails ? draftCurrencies : (contract.currencies || []))).length === 0 && (
                        <tr><td colSpan={isEditingDetails ? 5 : 4} className="p-4 text-center text-muted-foreground text-[12px]">{t("flanges.contracts.details.basePrices.empty")}</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Surcharges */}
              <Card className="p-6 border-border shadow-[var(--shadow-sm)] h-full">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[15px] font-semibold flex items-center gap-2"><DollarSign className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.surcharges.title")}</h3>
                  <AddSurchargeDialog onAdd={addSurcharge} availableCurrencies={(contract.currencies || []).map((c: any) => c.currency)} />
                </div>
                <div className="overflow-x-auto -mx-6 px-6">
                  <table className="w-full text-[13px] min-w-[650px]">
                    <thead className="bg-muted/40"><tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.type")}</th><th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.description")}</th>
                      <th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.value")}</th><th className="px-4 py-2 font-semibold">{t("flanges.contracts.details.surcharges.index")}</th>
                      <th className="px-4 py-2"></th>
                    </tr></thead>
                    <tbody className="divide-y divide-border">
                      {(contract.surcharges || []).map((s: any) => (
                        <tr key={s.id}>
                          <td className="px-4 py-3"><Badge variant="outline" className={`text-[10px] uppercase font-bold ${s.isIndexed ? "text-primary border-primary/30 bg-primary/5" : "text-foreground"}`}>{s.isIndexed ? t("flanges.contracts.details.indexedBadge") : t("flanges.contracts.details.fixedBadge")}</Badge></td>
                          <td className="px-4 py-3 font-medium">{s.description}</td>
                          <td className="px-4 py-3 font-mono text-[12px]">{s.isIndexed ? s.formula : `+${s.amount} ${s.currency || "EUR"}`}</td>
                          <td className="px-4 py-3 text-muted-foreground">{s.isIndexed ? s.indexSource : "-"}</td>
                          <td className="px-4 py-3 text-right">
                            <button onClick={() => removeSurcharge(s.id)} className="text-muted-foreground hover:text-danger p-1"><Trash2 className="h-4 w-4" /></button>
                          </td>
                        </tr>
                      ))}
                      {(contract.surcharges || []).length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted-foreground text-[12px]">{t("flanges.contracts.details.surcharges.empty")}</td></tr>}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
            

            {/* Monthly quotas */}
            {(isEditingDetails || (contract.monthlyQuotas || []).length > 0) && (() => {
              const quotasToUse = isEditingDetails ? draftQuotas : (contract.monthlyQuotas || []);
              
              const quotasByYear = [...quotasToUse]
                .sort((a, b) => a.month.localeCompare(b.month))
                .reduce((acc, q) => {
                  const year = q.month.match(/\d{4}/)?.[0] || "2026";
                  if (!acc[year]) acc[year] = [];
                  acc[year].push(q);
                  return acc;
                }, {} as Record<string, typeof contract.monthlyQuotas>);

              return (
                <Card className="p-6 border-border shadow-[var(--shadow-sm)] lg:col-span-2">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-[15px] font-semibold flex items-center gap-2"><BarChart3 className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.quotas.title")}</h3>
                    {isEditingDetails && (
                      <Button type="button" variant="outline" onClick={() => {
                        const nextMonth = draftQuotas.length > 0 
                          ? new Date(new Date(draftQuotas[draftQuotas.length - 1].month + "-01").setMonth(new Date(draftQuotas[draftQuotas.length - 1].month + "-01").getMonth() + 1)).toISOString().slice(0, 7)
                          : "2026-01";
                        setDraftQuotas([...draftQuotas, { month: nextMonth, maxTonnage: 1000, consumed: 0, regionScope: "Global" }]);
                      }} className="h-7 text-[11px] px-3">
                        <Plus className="w-3 h-3 mr-1" /> {t("flanges.contracts.details.quotas.addQuota")}
                      </Button>
                    )}
                  </div>
                  
                  {isEditingDetails ? (
                    <div className="space-y-3">
                      {draftQuotas.map((q, idx) => (
                        <div key={idx} className="grid grid-cols-[200px_140px_1fr_auto] gap-3 items-center p-3 rounded-xl border border-muted/30 bg-muted/5">
                          <Input type="month" value={q.month} onChange={e => {
                            const nq = [...draftQuotas];
                            nq[idx].month = e.target.value;
                            setDraftQuotas(nq);
                          }} className="h-9 text-[12px] bg-background" />
                          <select
                            value={q.regionScope || "Global"}
                            onChange={e => {
                              const nq = [...draftQuotas];
                              nq[idx].regionScope = e.target.value;
                              setDraftQuotas(nq);
                            }}
                            className="h-9 rounded-md border border-input bg-background px-2 text-[12px]"
                          >
                            <option value="Global">Global</option>
                            <option value="EU">EU</option>
                            <option value="TR">TR</option>
                            <option value="US">US</option>
                            <option value="CA">CA</option>
                          </select>
                          <div className="relative">
                            <Label className="absolute -top-2 left-3 bg-muted/5 px-1 text-[10px] text-muted-foreground uppercase font-bold tracking-wide">{t("flanges.contracts.details.maxVolume")}</Label>
                            <Input type="number" min="0" value={q.maxTonnage} onChange={e => {
                              const nq = [...draftQuotas];
                              nq[idx].maxTonnage = e.target.value;
                              setDraftQuotas(nq);
                            }} className="h-9 text-[12px] bg-background" />
                          </div>
                          <Button variant="ghost" onClick={() => setDraftQuotas(draftQuotas.filter((_, i) => i !== idx))} className="h-9 w-9 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      ))}
                      {draftQuotas.length === 0 && <div className="text-center p-4 text-[13px] text-muted-foreground border-2 border-dashed border-muted/30 rounded-xl">{t("flanges.contracts.details.noQuotasDefined")}</div>}
                    </div>
                  ) : (
                    <Accordion type="multiple" defaultValue={Object.keys(quotasByYear)} className="w-full space-y-3">
                      {Object.entries(quotasByYear).sort(([a], [b]) => a.localeCompare(b)).map(([year, quotas]) => {
                        const yearConsumed = (quotas as any[]).reduce((sum: number, q: any) => sum + q.consumed, 0);
                        const yearMax = (quotas as any[]).reduce((sum: number, q: any) => sum + q.maxTonnage, 0);
                        const yearPct = yearMax > 0 ? (yearConsumed / yearMax) * 100 : 0;
                        
                        return (
                          <AccordionItem key={year} value={year} className="border border-border rounded-lg px-4 bg-muted/20 data-[state=open]:bg-background data-[state=open]:shadow-sm transition-all">
                            <AccordionTrigger className="hover:no-underline py-3">
                            <div className="flex items-center justify-between w-full pr-4">
                              <span className="font-semibold text-[15px]">{year}</span>
                              <div className="flex items-center gap-4 text-[13px] font-normal text-muted-foreground">
                                <span>{fmt(yearConsumed)} / {fmt(yearMax)}t</span>
                                <div className="w-24 h-1.5 bg-border rounded-full overflow-hidden hidden sm:block">
                                  <div className={`h-full rounded-full ${yearPct > 90 ? "bg-danger" : yearPct > 75 ? "bg-warning" : "bg-primary"}`} style={{ width: `${Math.min(yearPct, 100)}%` }} />
                                </div>
                                <span className="w-8 text-right font-medium">{yearPct.toFixed(0)}%</span>
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="pt-2 pb-4">
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                              {(quotas as any[]).map((q: any) => {
                                const pct = q.maxTonnage > 0 ? (q.consumed / q.maxTonnage) * 100 : 0;
                                return (
                                  <div key={`${q.month}-${q.regionScope || 'Global'}`} className="p-3.5 rounded-lg border border-border bg-card shadow-sm">
                                    <div className="flex items-center justify-between mb-1">
                                      <p className="text-[12px] font-medium text-muted-foreground">{q.month}</p>
                                      {q.regionScope && q.regionScope !== "Global" && (
                                        <span className="text-[9px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-1.5 py-0.5 rounded-sm">{q.regionScope}</span>
                                      )}
                                    </div>
                                    <p className="text-[17px] font-semibold">{fmt(q.consumed)}<span className="text-[11px] font-normal text-muted-foreground"> / {fmt(q.maxTonnage)}t</span></p>
                                    <div className="h-1.5 w-full bg-muted overflow-hidden rounded-full mt-2.5">
                                      <div className={`h-full rounded-full ${pct > 90 ? "bg-danger" : pct > 75 ? "bg-warning" : "bg-primary"}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                                    </div>
                                    <p className="text-[10px] text-right mt-1 text-muted-foreground font-medium">{pct.toFixed(0)}%</p>
                                  </div>
                                );
                              })}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      );
                    })}
                  </Accordion>
                  )}
                </Card>
              );
            })()}
          </div>
        </TabsContent>

        {/* ===== TAB: Forecast ===== */}
        <TabsContent value="forecast" className="mt-0">
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-[16px] font-semibold flex items-center gap-2"><TrendingUp className="h-5 w-5 text-primary" /> {t("flanges.contracts.details.forecast.title")} {t("flanges.contracts.details.forecast.cumulative")}</h3>
                </div>
                {chartData.length > 0 ? (
                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 20, right: 30, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorCons" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="colorPred" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="var(--color-warning)" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="var(--color-warning)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" opacity={0.5} />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "var(--color-muted-foreground)" }} tickFormatter={(val) => `${val/1000}k`} domain={[0, contract.targetVolumeKg * 1.1]} />
                        <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "var(--shadow-lg)", backgroundColor: "var(--color-card)", fontSize: "13px" }} itemStyle={{ fontWeight: 500 }} formatter={(value: number) => [`${fmt(value)}t`, t("flanges.contracts.details.forecast.tons")]} />
                        <ReferenceLine y={contract.targetVolumeKg} stroke="var(--color-danger)" strokeDasharray="4 4" label={{ value: `${t("flanges.contracts.details.forecast.limit")}: ${fmt(contract.targetVolumeKg)}t`, position: "insideTopLeft", fontSize: 12, fill: "var(--color-danger)", fontWeight: 600 }} />
                        <Area type="monotone" dataKey="cumulativeConsumed" stroke="var(--color-primary)" strokeWidth={3} fillOpacity={1} fill="url(#colorCons)" name={t("flanges.contracts.details.forecast.real_consumption")} />
                        <Area type="monotone" dataKey="predictedCumulative" stroke="var(--color-warning)" strokeWidth={3} strokeDasharray="6 4" fillOpacity={1} fill="url(#colorPred)" name={t("flanges.contracts.details.forecast.projected_demand")} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : <p className="text-center text-muted-foreground py-12">{t("flanges.contracts.details.forecast.no_data")}</p>}
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
                <h3 className="text-[14px] font-semibold mb-4">{t("flanges.contracts.details.forecast.projection")}</h3>
                <div className="space-y-4">
                  <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.forecast.final_demand")}</p><p className={`text-xl font-bold ${finalPredictedVolume > contract.targetVolumeKg ? "text-danger" : ""}`}>{fmt(finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> / {fmt(contract.targetVolumeKg)} kg</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.forecast.projected_balance")}</p><p className="text-xl font-bold">{fmt(contract.targetVolumeKg - finalPredictedVolume)}<span className="text-sm font-normal text-muted-foreground"> kg</span></p></div>
                  <div><p className="text-[12px] text-muted-foreground">{t("flanges.contracts.details.forecast.depletion")}</p><p className="text-xl font-bold">{depletionDate}</p></div>
                  <div className="pt-3 border-t border-border">
                    <p className="text-[12px] text-muted-foreground mb-1">{t("flanges.contracts.details.forecast.end_date")}</p>
                    <p className="font-medium text-[13px]">{contract.validUntil}</p>
                  </div>
                </div>
              </Card>

              <Card className={`p-5 border shadow-[var(--shadow-sm)] ${depletionBeforeEnd ? "border-danger/30 bg-danger/5" : (contract.targetVolumeKg - finalPredictedVolume) < 5000 ? "border-warning/30 bg-warning/5" : "border-success/30 bg-success/5"}`}>
                {depletionBeforeEnd ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-danger mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-danger">{t("flanges.contracts.details.forecast.alert.danger.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("flanges.contracts.details.forecast.alert.danger.desc").replace("{date}", depletionDate)}</p></div>
                  </div>
                ) : (contract.targetVolumeKg - finalPredictedVolume) < 5000 ? (
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-warning mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-warning">{t("flanges.contracts.details.forecast.alert.warning.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("flanges.contracts.details.forecast.alert.warning.desc").replace("{tons}", fmt(contract.targetVolumeKg - finalPredictedVolume))}</p></div>
                  </div>
                ) : (
                  <div className="flex items-start gap-3">
                    <TrendingDown className="h-5 w-5 text-success mt-0.5" />
                    <div><p className="font-semibold text-[13px] text-success">{t("flanges.contracts.details.forecast.alert.success.title")}</p><p className="text-[12px] text-muted-foreground mt-1">{t("flanges.contracts.details.forecast.alert.success.desc")}</p></div>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* ===== TAB: History ===== */}
        <TabsContent value="history" className="mt-0">
          <Card className="p-6 border-border shadow-[var(--shadow-sm)]">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[15px] font-semibold flex items-center gap-2"><History className="h-4 w-4 text-muted-foreground" /> {t("flanges.contracts.details.history.title")}</h3>
              
              <Dialog open={isAddNoteOpen} onOpenChange={setIsAddNoteOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8 text-[12px]"><Plus className="h-3 w-3 mr-1" /> {t("flanges.contracts.details.addNote")}</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                  <DialogHeader>
                    <DialogTitle>{t("flanges.contracts.details.addEvent")}</DialogTitle>
                    <DialogDescription>
                      {t("flanges.contracts.details.addEventDesc")}
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="desc" className="text-[12px]">{t("flanges.contracts.details.milestoneDesc")}</Label>
                      <Input id="desc" value={newNoteDesc} onChange={(e) => setNewNoteDesc(e.target.value)} placeholder={t("flanges.contracts.details.milestoneDescPlaceholder")} className="h-8 text-[13px]" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[12px]">{t("flanges.contracts.details.eventStatus")}</Label>
                      <div className="flex gap-2">
                        <button onClick={() => setNewNoteOutcome("pending")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "pending" ? "border-warning bg-warning/10 text-warning" : "border-border text-muted-foreground hover:bg-muted/50"}`}>{t("flanges.contracts.details.eventPending")}</button>
                        <button onClick={() => setNewNoteOutcome("approved")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "approved" ? "border-success bg-success/10 text-success" : "border-border text-muted-foreground hover:bg-muted/50"}`}>{t("flanges.contracts.details.eventApproved")}</button>
                        <button onClick={() => setNewNoteOutcome("rejected")} className={`flex-1 py-1.5 text-[12px] rounded-md font-medium border ${newNoteOutcome === "rejected" ? "border-danger bg-danger/10 text-danger" : "border-border text-muted-foreground hover:bg-muted/50"}`}>{t("flanges.contracts.details.eventRejected")}</button>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsAddNoteOpen(false)} className="h-8 text-[12px]">{t("common.cancel")}</Button>
                    <Button 
                      className="h-8 text-[12px]"
                      disabled={!newNoteDesc.trim()}
                      onClick={async () => {
                        const today = new Date();
                        const newNote = {
                          id: `N-NEW-${Date.now()}`,
                          date: today.toISOString().split('T')[0],
                          description: newNoteDesc,
                          year: today.getFullYear(),
                          outcome: newNoteOutcome
                        };
                        setContract({
                          ...contract,
                          negotiationHistory: [newNote, ...(contract.negotiationHistory || [])]
                        });
                        setNewNoteDesc("");
                        setNewNoteOutcome("pending");
                        setIsAddNoteOpen(false);
                        await addContractNegotiation({ data: { contractId: contract.id, ...newNote } as any });
                      }}
                    >
                      {t("flanges.contracts.details.saveEvent")}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
            <div className="space-y-4">
              {(contract.negotiationHistory || []).map((n: any, i: number) => (
                <div key={n.id} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className={`h-3 w-3 rounded-full ${n.outcome === "approved" ? "bg-success" : n.outcome === "rejected" ? "bg-danger" : "bg-warning"}`} />
                    {i < (contract.negotiationHistory || []).length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
                  </div>
                  <div className="pb-4">
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-medium">{n.description}</p>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-medium uppercase ${n.outcome === "approved" ? "bg-success/10 text-success" : n.outcome === "rejected" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"}`}>{n.outcome === "approved" ? t("flanges.contracts.details.history.approved") : n.outcome === "rejected" ? t("flanges.contracts.details.history.rejected") : t("flanges.contracts.details.history.pending")}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">{n.date} · {t("flanges.contracts.details.general.year")} {n.year}</p>
                  </div>
                </div>
              ))}
              {(contract.negotiationHistory || []).length === 0 && <p className="text-center text-muted-foreground">{t("flanges.contracts.details.history.empty")}</p>}
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}


