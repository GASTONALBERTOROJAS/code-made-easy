import { useState, useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Globe2, Euro, DollarSign, Filter, Calendar, ChevronDown, FilterX, Check, ChevronsUpDown } from "lucide-react";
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
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  MOCK_CONTRACTS, MOCK_PROJECTS, REGIONS, COUNTRY_NAMES,
  getEffectiveStatus,
  type Contract, type MonthlyQuota,
} from "@/lib/mock-data/steel-data";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/steel/contracts/")({
  component: ContractsList,
});

// ============================================================
// 3-segment bar: Consumed | Pending (CAO/PRE) | Remaining
// ============================================================
function ContractBar({ contract }: { contract: Contract }) {
  const { t } = useI18n();
  const consumed = contract.consumedVolumeT;
  const pending = MOCK_PROJECTS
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
      <div className="h-3 w-full bg-muted/30 overflow-hidden rounded-full flex shadow-inner">
        <div className="h-full bg-success border-r border-background/20" style={{ width: `${pctConsumed}%` }} title={`${t("steel.contracts.tooltip.consumed")}: ${fmt(consumed)}t`} />
        <div className="h-full bg-warning border-r border-background/20" style={{ width: `${pctPending}%` }} title={`${t("steel.contracts.tooltip.pending")}: ${fmt(pending)}t`} />
        <div className="h-full bg-muted-foreground/15" style={{ width: `${pctRemaining}%` }} title={`${t("steel.contracts.tooltip.remaining")}: ${fmt(remaining)}t`} />
      </div>
      <div className="flex justify-between text-[11.5px] mt-2 text-muted-foreground font-medium px-1">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-success shadow-sm inline-block" />{fmt(consumed)}t</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-warning shadow-sm inline-block" />{fmt(pending)}t</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30 shadow-sm inline-block" />{fmt(remaining)}t</span>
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
  "Custom..."
];

const AVAILABLE_STEEL_GRADES = ["S355M", "S355ML", "S420M", "S460M", "S500M", "S355J2+N", "S355NL"];
const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];
const PAYMENT_TERMS = ["Net 30 days", "Net 45 days", "Net 60 days", "EOM + 30 days", "EOM + 45 days", "EOM + 60 days", "Advance Payment", "LC at sight"];

// ============================================================
// New Contract Dialog
// ============================================================
function NewContractDialog({ onAdd, contracts }: { onAdd: (c: Contract) => void, contracts: Contract[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [country, setCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [volume, setVolume] = useState("50000");
  const [orderCutOff, setOrderCutOff] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [productionTime, setProductionTime] = useState("4");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [allowedRegionsMap, setAllowedRegionsMap] = useState<Record<string, { code: string, incoterm: string, freightCost: string, moq: string, transitTime: string }[]>>({});
  const [countryDrafts, setCountryDrafts] = useState<Record<string, { code: string, incoterm: string, freightCost: string, moq: string, transitTime: string }>>({});
  
  const addRegion = (r: string) => {
    if (!r || allowedRegionsMap[r]) return;
    setAllowedRegionsMap(prev => ({ ...prev, [r]: [] }));
    setCountryDrafts(prev => ({ ...prev, [r]: { code: "", incoterm: "", freightCost: "", moq: "", transitTime: "" } }));
  };
  
  const updateCountryDraft = (r: string, field: "code" | "incoterm" | "freightCost" | "moq" | "transitTime", val: string) => {
    setCountryDrafts(prev => ({ 
      ...prev, 
      [r]: { ...(prev[r] || { code: "", incoterm: "", freightCost: "", moq: "", transitTime: "" }), [field]: val } 
    }));
  };

  const addCountry = (r: string) => {
    const draft = countryDrafts[r];
    if (!draft || !draft.code) return;
    if (allowedRegionsMap[r]?.some(c => c.code === draft.code)) return;
    setAllowedRegionsMap(prev => ({ ...prev, [r]: [...prev[r], { ...draft }] }));
    setCountryDrafts(prev => ({ ...prev, [r]: { code: "", incoterm: "", freightCost: "", moq: "", transitTime: "" } }));
  };
  
  const removeCountry = (r: string, code: string) => {
    setAllowedRegionsMap(prev => ({ ...prev, [r]: prev[r].filter(x => x.code !== code) }));
  };

  const preventInvalidNumberKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['e', 'E', '+', '-'].includes(e.key)) {
      e.preventDefault();
    }
  };
  
  const removeRegion = (r: string) => {
    const next = { ...allowedRegionsMap };
    delete next[r];
    setAllowedRegionsMap(next);
    
    const nextDrafts = { ...countryDrafts };
    delete nextDrafts[r];
    setCountryDrafts(nextDrafts);
  };
  const [incoterm, setIncoterm] = useState("FCA");
  const [isGlobalIncoterm, setIsGlobalIncoterm] = useState(true);
  const [minThick, setMinThick] = useState("8");
  const [maxThick, setMaxThick] = useState("80");
  const [maxWidth, setMaxWidth] = useState("4000");
  const [maxLength, setMaxLength] = useState("16000");
  const [maxWeight, setMaxWeight] = useState("32");
  const [steelGrades, setSteelGrades] = useState<string[]>([]);
  const [newGradeInput, setNewGradeInput] = useState("");
  const [currencies, setCurrencies] = useState([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }]);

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

  const addCurrency = () => setCurrencies([...currencies, { currency: "USD", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }]);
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

  const isValid = Boolean(
    supplier.trim() && 
    country && 
    volume && 
    paymentTerms && 
    productionTime && 
    validFrom && 
    validUntil &&
    currencies.every(c => c.basePrice)
  );

  const handleSave = () => {
    if (!isValid) return;
    const newContract: Contract = {
      id: `CTR-2026-${Math.floor(Math.random() * 900) + 100}`,
      supplierName: supplier,
      supplierCountry: country || "XX",
      status: "draft",
      year: 2026,
      targetVolumeT: parseInt(volume) || 50000,
      consumedVolumeT: 0,
      currencies: currencies.map(c => ({
        type: c.type,
        currency: c.currency,
        basePrice: parseFloat(c.basePrice) || 0,
        conditions: c.conditions || "Precio base"
      })),
      primaryCurrency: currencies.find(c => c.type === "Base Price")?.currency || currencies[0]?.currency || "EUR",
      validFrom: validFrom || "2026-07-01",
      validUntil: validUntil || "2027-06-30",
      productionTimeWeeks: parseInt(productionTime) || 4,
      orderCutOffDay: orderCutOff ? parseInt(orderCutOff) : undefined,
      paymentTerms: paymentTerms || undefined,
      ...(isGlobalIncoterm ? { incoterm: incoterm || "FCA" } : {}),
      surcharges: [],
      notes: additionalConditions || undefined,
      allowedRegions: Object.entries(allowedRegionsMap).map(([region, countries]) => ({ 
        region, 
        countries: countries.map(c => ({
          code: c.code,
          moqT: c.moq ? parseInt(c.moq) : undefined,
          transitTimeWeeks: c.transitTime ? parseInt(c.transitTime) : undefined,
          ...(isGlobalIncoterm ? {} : { incoterm: c.incoterm || "FCA", freightCost: c.freightCost ? parseFloat(c.freightCost) : undefined })
        }))
      })),
      plateConditions: {
        minThickness: parseInt(minThick) || 8,
        maxThickness: parseInt(maxThick) || 80,
        maxWidth: parseInt(maxWidth) || 4000,
        maxLength: parseInt(maxLength) || 16000,
        maxWeight: parseInt(maxWeight) || 32,
        steelGrades: steelGrades.length > 0 ? steelGrades : ["S355M"],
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
    onAdd(newContract);
    setOpen(false);
    setSupplier(""); setCountry(""); setVolume(""); setIncoterm("FCA"); setIsGlobalIncoterm(true);
    setCurrencies([{ currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }]);
    setHasQuotas(false); setMonthlyQuotas([]);
    setAllowedRegionsMap({}); setAdditionalConditions(""); setProductionTime("4"); setTransitTime("0"); setMoq(""); setPaymentTerms("");
    setMinThick("8"); setMaxThick("80"); setMaxWidth("4000"); setMaxLength("16000"); setMaxWeight("32"); setSteelGrades([]); setNewGradeInput("");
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-primary text-primary-foreground gap-2 h-9 text-[13px] shadow-sm font-medium">
          <Plus className="w-4 h-4" /> {t("steel.contracts.new.btn")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[700px] max-h-[85vh] overflow-y-auto">
        <DialogHeader className="mb-4">
          <DialogTitle className="text-xl">{t("steel.contracts.new.title")}</DialogTitle>
          <DialogDescription className="text-muted-foreground">{t("steel.contracts.new.subtitle")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">{t("steel.contracts.new.supplier")} <span className="text-danger">*</span></Label>
              <Input maxLength={70} value={supplier} onChange={e => setSupplier(e.target.value)} placeholder={t("steel.contracts.new.supplierPlaceholder")} className="h-9 text-[13px]" />
            </div>

            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">{t("steel.contracts.new.country")} <span className="text-danger">*</span></Label>
              <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={countryOpen}
                    className="w-full justify-between h-9 text-[13px] font-normal"
                  >
                    {country
                      ? COUNTRY_NAMES[country]
                      : t("steel.contracts.new.countryPlaceholder")}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[300px] p-0">
                  <Command>
                    <CommandInput placeholder="Buscar país..." />
                    <CommandList>
                      <CommandEmpty>No se encontró el país.</CommandEmpty>
                      <CommandGroup>
                        {Object.entries(COUNTRY_NAMES).sort((a, b) => a[1].localeCompare(b[1])).map(([code, name]) => (
                          <CommandItem
                            key={code}
                            value={name}
                            onSelect={() => {
                              setCountry(code === country ? "" : code);
                              setCountryOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                country === code ? "opacity-100" : "opacity-0"
                              )}
                            />
                            {name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">{t("steel.contracts.new.volume")} <span className="text-danger">*</span></Label>
              <Input type="number" min="0" max="9999999" value={volume} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 7) setVolume(e.target.value); }} className="h-9 text-[13px]" />
            </div>
            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">Order Cut-off (Day)</Label>
              <Input type="number" min="1" max="31" value={orderCutOff} onKeyDown={preventInvalidNumberKeys} onChange={e => { const val = parseInt(e.target.value); if (!e.target.value || (val >= 1 && val <= 31)) setOrderCutOff(e.target.value); }} className="h-9 text-[13px]" placeholder="1-31 (Optional)" />
            </div>
            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">Payment Terms <span className="text-danger">*</span></Label>
              <select value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)} className="w-full h-9 rounded-md border border-border bg-background px-3 text-[13px] font-normal">
                <option value="">Seleccionar...</option>
                {PAYMENT_TERMS.map(pt => <option key={pt} value={pt}>{pt}</option>)}
              </select>
            </div>
            
            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">Production Time (weeks) <span className="text-danger">*</span></Label>
              <Input type="number" min="0" value={productionTime} onKeyDown={preventInvalidNumberKeys} onChange={e => setProductionTime(e.target.value)} className="h-9 text-[13px]" />
            </div>

            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">{t("steel.contracts.new.validFrom")} <span className="text-danger">*</span></Label>
              <Input type="date" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="h-9 text-[13px]" />
            </div>
            <div className="grid gap-2">
              <Label className="text-[12px] font-semibold">{t("steel.contracts.new.validUntil")} <span className="text-danger">*</span></Label>
              <Input type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} className="h-9 text-[13px]" />
            </div>
            <div className="grid gap-2" />
          </div>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between mb-3">
              <Label className="text-[12px] font-semibold">{t("steel.contracts.new.pricing")} <span className="text-danger">*</span></Label>
              <Button type="button" variant="outline" onClick={addCurrency} className="h-7 text-[11px] px-3">
                <Plus className="w-3 h-3 mr-1" /> {t("steel.contracts.new.addCondition")}
              </Button>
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
                  case "Custom...": return t("steel.contracts.new.cond.custom");
                  default: return cond;
                }
              };
              const getPlaceholder = (cond: string) => {
                switch (cond) {
                  case "Thickness": return t("steel.contracts.new.cond.placeholder.thickness");
                  case "Weight": return t("steel.contracts.new.cond.placeholder.weight");
                  case "Length": return t("steel.contracts.new.cond.placeholder.length");
                  default: return t("steel.contracts.new.cond.placeholder.other");
                }
              };

              return (
                <div key={idx} className="grid grid-cols-[150px_80px_100px_1fr_auto] gap-2 items-start mb-2">
                  <div>
                    <select value={curr.type} onChange={e => updateCurrency(idx, "type", e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px]">
                      {PREDEFINED_CONDITIONS.map(cond => <option key={cond} value={cond}>{getConditionLabel(cond)}</option>)}
                    </select>
                  </div>
                  <div>
                    {["EUR", "USD", "CNY"].includes(curr.currency) ? (
                      <select value={curr.currency} onChange={e => updateCurrency(idx, "currency", e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px]">
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                        <option value="CNY">CNY</option>
                        <option value="Other">{t("steel.contracts.new.cond.custom")}</option>
                      </select>
                    ) : (
                      <div className="relative">
                        <Input maxLength={3} value={curr.currency === "Other" ? "" : curr.currency} onChange={e => updateCurrency(idx, "currency", e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase())} placeholder="XXX" className="h-9 pr-6 text-[13px] uppercase font-medium tracking-widest" autoFocus />
                        <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[12px] font-bold" onClick={() => updateCurrency(idx, "currency", "EUR")}>✕</button>
                      </div>
                    )}
                  </div>
                  <div>
                    <Input type="number" value={curr.basePrice} onChange={e => updateCurrency(idx, "basePrice", e.target.value)} placeholder="Price *" className="h-9 text-[13px]" />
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
                          className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px]"
                        />
                        <datalist id="available-grades">
                          {steelGrades.map(grade => (
                            <option key={grade} value={grade} />
                          ))}
                        </datalist>
                      </>
                    ) : curr.type !== "Base Price" ? (
                      <Input 
                        value={curr.conditions === curr.type ? "" : curr.conditions} 
                        onChange={e => updateCurrency(idx, "conditions", e.target.value)} 
                        placeholder={getPlaceholder(curr.type)}
                        className="h-9 text-[13px]" 
                      />
                    ) : null}
                  </div>
                  {currencies.length > 1 ? (
                    <Button variant="ghost" onClick={() => removeCurrency(idx)} className="h-9 w-9 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10">×</Button>
                  ) : <div className="w-9" />}
                </div>
              );
            })}
          </div>

          <div className="border-t border-border pt-4">
            <div className="grid grid-cols-2 gap-6 mb-4">
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[12px] font-semibold">Incoterm</Label>
                  <div className="flex items-center space-x-2">
                    <Checkbox id="global-incoterm" checked={isGlobalIncoterm} onCheckedChange={(checked) => setIsGlobalIncoterm(checked as boolean)} />
                    <label htmlFor="global-incoterm" className="text-[11px] font-medium leading-none cursor-pointer">Global</label>
                  </div>
                </div>
                {isGlobalIncoterm ? (
                  <select value={incoterm} onChange={e => setIncoterm(e.target.value)} className="h-9 rounded-md border border-border bg-background px-3 text-[13px]">
                    <option value="">Seleccionar...</option>
                    {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                  </select>
                ) : (
                  <div className="h-9 flex items-center px-3 border border-dashed border-muted-foreground/30 bg-muted/5 rounded-md text-[12px] text-muted-foreground">Definido por país destino</div>
                )}
              </div>
              
              <div className="grid gap-2">
                <Label className="text-[12px] font-semibold">Quotas</Label>
                <div className="flex items-center space-x-2 h-9">
                  <Checkbox id="hasQuotas" checked={hasQuotas} onCheckedChange={(checked) => setHasQuotas(checked as boolean)} />
                  <label htmlFor="hasQuotas" className="text-[13px] font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer">
                    Has Monthly Quotas?
                  </label>
                </div>
              </div>
            </div>
            
            {hasQuotas && (
              <div className="bg-muted/5 p-4 rounded-lg border border-border">
                <div className="flex items-center justify-between mb-3">
                  <Label className="text-[12px] font-semibold">Monthly Quotas</Label>
                  <Button type="button" variant="outline" onClick={addQuota} className="h-7 text-[11px] px-3 bg-background">
                    <Plus className="w-3 h-3 mr-1" /> Add Month
                  </Button>
                </div>
                {monthlyQuotas.map((quota, idx) => (
                  <div key={idx} className="grid grid-cols-[130px_110px_1fr_auto] gap-2 items-center mb-2">
                    <Input type="month" value={quota.month} onChange={e => updateQuota(idx, "month", e.target.value)} className="h-9 text-[13px] bg-background" />
                    <select
                      value={quota.regionScope || "Global"}
                      onChange={e => updateQuota(idx, "regionScope", e.target.value)}
                      className="h-9 rounded-md border border-border bg-background px-2 text-[12px]"
                    >
                      <option value="Global">Global</option>
                      {Object.keys(allowedRegionsMap).map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <div className="relative">
                      <Label className="absolute -top-2 left-2 bg-background px-1 text-[9px] text-muted-foreground uppercase">Max Tonnage</Label>
                      <Input type="number" min="0" value={quota.maxTonnage} onChange={e => updateQuota(idx, "maxTonnage", e.target.value)} className="h-9 text-[13px] bg-background" />
                    </div>
                    <Button variant="ghost" onClick={() => removeQuota(idx)} className="h-9 w-9 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10">×</Button>
                  </div>
                ))}
                {monthlyQuotas.length === 0 && (
                  <p className="text-[12px] text-muted-foreground italic">Click "Add Month" to define quotas.</p>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <Label className="text-[12px] font-semibold block mb-3">{t("steel.contracts.new.regions")}</Label>
            <div className="space-y-3">
              <select onChange={e => { addRegion(e.target.value); e.target.value = ""; }} className="w-full h-9 rounded-md border border-border bg-muted/10 px-3 text-[13px] text-muted-foreground">
                <option value="">{t("steel.contracts.new.addRegion")}</option>
                {Object.keys(REGIONS).filter(r => !allowedRegionsMap[r]).map(r => <option key={r} value={r}>{r}</option>)}
              </select>
              {Object.entries(allowedRegionsMap).map(([r, countries]) => {
                const draft = countryDrafts[r] || { code: "", incoterm: "", freightCost: "", moq: "", transitTime: "" };
                return (
                <div key={r} className="p-3 bg-muted/10 rounded-lg border">
                  <div className="flex justify-between mb-2">
                    <span className="text-[13px] font-semibold">{r}</span>
                    <button onClick={() => removeRegion(r)} className="text-[11px] text-danger">{t("common.delete")}</button>
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <select value={draft.code} onChange={e => updateCountryDraft(r, "code", e.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-[12px] w-[150px]">
                        <option value="">{t("steel.contracts.new.addCountry")}</option>
                        {REGIONS[r].filter(c => !countries.some(x => x.code === c)).map(c => <option key={c} value={c}>{COUNTRY_NAMES[c] || c}</option>)}
                      </select>
                      <Input type="number" min="0" value={draft.moq} onChange={e => updateCountryDraft(r, "moq", e.target.value)} placeholder="MOQ (t)" className="h-8 text-[12px] w-[100px]" />
                      <Input type="number" min="0" value={draft.transitTime} onChange={e => updateCountryDraft(r, "transitTime", e.target.value)} placeholder="Transit (wks)" className="h-8 text-[12px] w-[100px]" />
                      {!isGlobalIncoterm && (
                        <>
                          <select value={draft.incoterm} onChange={e => updateCountryDraft(r, "incoterm", e.target.value)} onKeyDown={e => e.key === 'Enter' && addCountry(r)} className="h-8 rounded-md border border-border bg-background px-2 text-[12px] w-[90px]">
                            <option value="">Incoterm</option>
                            {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                          </select>
                          <Input type="number" min="0" value={draft.freightCost} onChange={e => updateCountryDraft(r, "freightCost", e.target.value)} onKeyDown={e => e.key === 'Enter' && addCountry(r)} placeholder="Coste €/t" className="h-8 text-[12px] w-[100px]" />
                        </>
                      )}
                      <Button variant="secondary" type="button" onClick={() => addCountry(r)} disabled={!draft.code} className="h-8 px-3 text-[12px]">{t("common.add", "Add")}</Button>
                    </div>
                    {countries.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {countries.map(c => (
                          <div key={c.code} className="flex items-center gap-2 bg-background border border-border rounded-md p-1 px-2.5 text-[12px] w-fit">
                            <span className="font-medium">{COUNTRY_NAMES[c.code] || c.code}</span>
                            {(!isGlobalIncoterm && (c.incoterm || c.freightCost)) && (
                              <div className="flex items-center gap-1.5 border-l border-border pl-2 ml-1">
                                {c.incoterm && <Badge variant="secondary" className="font-normal text-[10px] h-5 px-1.5">{c.incoterm}</Badge>}
                                {c.freightCost && <span className="text-muted-foreground whitespace-nowrap">{c.freightCost} €/t</span>}
                              </div>
                            )}
                            {(c.moq || c.transitTime) && (
                              <div className="flex items-center gap-1.5 border-l border-border pl-2 ml-1">
                                {c.moq && <span className="text-muted-foreground whitespace-nowrap">MOQ: {c.moq}t</span>}
                                {c.transitTime && <span className="text-muted-foreground whitespace-nowrap">Transit: {c.transitTime}w</span>}
                              </div>
                            )}
                            <button onClick={() => removeCountry(r, c.code)} className="text-danger ml-1 text-[14px] leading-none hover:text-danger/70">×</button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )})}
            </div>
          </div>
          
          {/* Plate Conditions */}
          <div className="border-t border-border pt-4">
            <Label className="text-[12px] font-semibold">{t("steel.contracts.new.plateConds")}</Label>
            
            <div className="grid grid-cols-2 gap-4 mt-2 mb-3">
              <div className="grid gap-1">
                <Label className="text-[11px] text-muted-foreground">{t("steel.contracts.new.minThick")}</Label>
                <Input type="number" min="0" max="500" value={minThick} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMinThick(e.target.value); }} className="h-8 text-[12px]" />
              </div>
              <div className="grid gap-1">
                <Label className="text-[11px] text-muted-foreground">{t("steel.contracts.new.maxThick")}</Label>
                <Input type="number" min="0" max="500" value={maxThick} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxThick(e.target.value); }} className="h-8 text-[12px]" />
              </div>
              <div className="grid gap-1">
                <Label className="text-[11px] text-muted-foreground">{t("steel.contracts.new.maxWidth")}</Label>
                <Input type="number" min="0" max="5000" value={maxWidth} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxWidth(e.target.value); }} className="h-8 text-[12px]" />
              </div>
              <div className="grid gap-1">
                <Label className="text-[11px] text-muted-foreground">{t("steel.contracts.new.maxLength")}</Label>
                <Input type="number" min="0" max="30000" value={maxLength} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxLength(e.target.value); }} className="h-8 text-[12px]" />
              </div>
              <div className="grid gap-1 col-span-2">
                <Label className="text-[11px] text-muted-foreground">{t("steel.contracts.new.maxWeight")}</Label>
                <Input type="number" min="0" max="100" value={maxWeight} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 6) setMaxWeight(e.target.value); }} className="h-8 text-[12px]" />
              </div>
            </div>

            <div className="grid gap-1">
              <Label className="text-[11px] text-muted-foreground mb-1">{t("steel.contracts.new.steelGrades")}</Label>
              <div className="flex flex-wrap gap-2 items-center">
                {steelGrades.map(g => (
                  <Badge
                    key={g}
                    variant="default"
                    className="font-normal text-[11px] flex items-center gap-1.5 pl-2.5 pr-1.5 py-1"
                  >
                    {g}
                    <button onClick={() => toggleSteelGrade(g)} className="h-4 w-4 rounded-full hover:bg-black/20 flex items-center justify-center transition-colors">
                      <span className="sr-only">Eliminar</span>
                      ×
                    </button>
                  </Badge>
                ))}
                <Input 
                  value={newGradeInput}
                  onChange={e => setNewGradeInput(e.target.value)}
                  onKeyDown={handleAddGrade}
                  placeholder={t("steel.contracts.new.addGrade")}
                  className="h-7 w-[140px] text-[11px] px-2 py-0 border-dashed bg-transparent"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between mb-2">
              <Label className="text-[12px] font-semibold">{t("steel.contracts.new.notes")}</Label>
              <span className="text-[11px] text-muted-foreground">{additionalConditions.length} / 1000</span>
            </div>
            <textarea maxLength={1000} value={additionalConditions} onChange={e => setAdditionalConditions(e.target.value)} placeholder={t("steel.contracts.new.notesPlaceholder")} className="w-full h-20 p-3 rounded-md border border-border bg-background resize-none text-[13px]" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} className="h-9 text-[13px]">{t("common.cancel")}</Button>
          <Button onClick={handleSave} disabled={!isValid} className="h-9 text-[13px] bg-primary">{t("steel.contracts.new.save")}</Button>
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
        <button className="h-10 flex items-center justify-between min-w-[160px] gap-2 rounded-xl border-0 bg-muted/20 px-4 text-[13px] font-medium text-foreground focus:ring-1 focus:ring-primary/30 outline-none cursor-pointer">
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
// Contracts List View
// ============================================================
function ContractsList() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [contracts, setContracts] = useState(MOCK_CONTRACTS);
  const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
  const [filterYears, setFilterYears] = useState<string[]>([]);
  const [filterRegions, setFilterRegions] = useState<string[]>([]);

  const years = useMemo(() => [...new Set(contracts.map(c => c.year))].sort((a, b) => b - a), [contracts]);

  const updateStatus = (id: string, newStatus: string) => {
    setContracts(contracts.map(c => c.id === id ? { ...c, status: newStatus } : c));
  };

  const filtered = useMemo(() => {
    return contracts.filter(c => {
      const search = q.trim().toLowerCase();
      const effStatus = getEffectiveStatus(c);
      if (search && !c.supplierName.toLowerCase().includes(search) && !c.id.toLowerCase().includes(search) && !c.supplierCountry.toLowerCase().includes(search)) return false;
      if (filterStatuses.length > 0 && !filterStatuses.includes(effStatus)) return false;
      if (filterYears.length > 0 && !filterYears.includes(c.year.toString())) return false;
      if (filterRegions.length > 0 && !c.allowedRegions.some(r => filterRegions.includes(r.region))) return false;
      return true;
    });
  }, [q, contracts, filterStatuses, filterYears, filterRegions]);

  const hasFilters = filterStatuses.length > 0 || filterYears.length > 0 || filterRegions.length > 0;

  const activeCount = contracts.filter(c => c.status === "active").length;
  const totalVolume = contracts.filter(c => c.status === "active").reduce((acc, c) => acc + c.targetVolumeT, 0);
  const totalConsumed = contracts.filter(c => c.status === "active").reduce((acc, c) => acc + c.consumedVolumeT, 0);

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
      actions={<NewContractDialog onAdd={(c) => { setContracts([c, ...contracts]); MOCK_CONTRACTS.push(c); }} contracts={contracts} />}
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
        <div className="px-6 py-5 border-b border-muted/50 flex flex-wrap items-center gap-3">
          <div className="relative w-[280px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar contrato o proveedor..." className="pl-9 h-10 text-[13.5px] bg-muted/20 border-0 shadow-none focus-visible:ring-1 focus-visible:ring-primary/30 rounded-xl" />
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
            <thead className="bg-muted/10 border-b border-muted/30">
              <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground">
                <th className="px-6 py-4 font-semibold">Estado</th>
                <th className="px-4 py-4 font-semibold">Volumen</th>
                <th className="px-4 py-4 font-semibold">Contrato</th>
                <th className="px-4 py-4 font-semibold">Proveedor</th>
                <th className="px-4 py-4 font-semibold">Región</th>
                <th className="px-4 py-4 font-semibold">País</th>
                <th className="px-4 py-4 font-semibold">Regiones Entrega</th>
                <th className="px-4 py-4 font-semibold">Incoterm</th>
                <th className="px-4 py-4 font-semibold">Vigencia</th>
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
                    <DropdownMenu>
                      <DropdownMenuTrigger className="outline-none">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide cursor-pointer hover:opacity-80 transition-opacity ${statusColor[getEffectiveStatus(c)] || ""}`}>
                          {t(`steel.contracts.status.${getEffectiveStatus(c)}`)}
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
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "consumed")}>
                          <span className="text-destructive font-medium">{t("steel.contracts.status.consumed")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "expired")}>
                          <span className="text-muted-foreground font-medium">{t("steel.contracts.status.expired")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "inactive")}>
                          <span className="text-secondary-foreground font-medium">{t("steel.contracts.status.inactive")}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                  <td className="px-4 py-4">
                    <ContractBar contract={c} />
                  </td>
                  <td className="px-4 py-4">
                    <span className="font-mono bg-muted/30 px-2 py-1.5 rounded text-[12px] font-semibold tracking-tight">{c.id}</span>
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
                    <div className="flex flex-wrap gap-1.5">
                      {c.allowedRegions.map(r => (
                        <span key={r.region} className="px-2 py-0.5 rounded-md bg-muted/40 text-[11.5px] font-medium text-foreground/80">{r.region}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-4 text-muted-foreground text-[12.5px] font-medium whitespace-nowrap">
                    {c.incoterm || <span className="text-primary font-semibold italic text-[11px] bg-primary/5 px-2 py-0.5 rounded-full">Múltiple</span>}
                  </td>
                  <td className="px-4 py-4 text-muted-foreground text-[12.5px] font-medium whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground/70" /> 
                      {c.validUntil.split('-')[2]}/{c.validUntil.split('-')[1]}/{c.validUntil.split('-')[0].slice(-2)}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">No se encontraron contratos</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Legend */}
        <div className="px-6 py-4 border-t border-muted/30 bg-muted/5 flex items-center gap-6 text-[12px] font-medium text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-success shadow-sm" />{t("steel.contracts.legend.consumed")}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-warning shadow-sm" />{t("steel.contracts.legend.pending")}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/20 shadow-sm" />{t("steel.contracts.legend.remaining")}</span>
        </div>
      </Card>
    </PageShell>
  );
}
