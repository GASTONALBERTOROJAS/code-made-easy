import { useState, useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Globe2, Euro, DollarSign, Filter, Calendar, ChevronDown, FilterX, Check, ChevronsUpDown, Factory, MapPin, Trash2, Copy, RotateCcw } from "lucide-react";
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
import { REGIONS, COUNTRY_NAMES } from "@/lib/constants";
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
  const pending = projects
    .filter(p => p.contractAssignments.some(a => a.contractId === contract.id))
    .filter(p => ["cao", "pre_release", "pre_approved"].includes(p.status))
    .reduce((sum, p) => {
      const assignment = p.contractAssignments.find(a => a.contractId === contract.id);
      return sum + (assignment?.tonnageAssigned || 0);
    }, 0);
  const isDoorFrames = contract.componentType === "door_frames";
  const unit = isDoorFrames ? "sets" : "t";
  const total = isDoorFrames ? (contract.targetVolumeSets || 0) : contract.targetVolumeKg;
  const consumed = isDoorFrames ? (contract.consumedVolumeSets || 0) : contract.consumedVolumeKg;
  const remaining = Math.max(total - consumed - pending, 0);

  const pctConsumed = total > 0 ? (consumed / total) * 100 : 0;
  const pctPending = total > 0 ? (pending / total) * 100 : 0;
  const pctRemaining = total > 0 ? (remaining / total) * 100 : 0;

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(Math.round(v));

  return (
    <div className="w-full min-w-[250px] max-w-[280px]">
      <div className="h-3 w-full bg-muted/30 overflow-hidden rounded-full flex shadow-inner">
        <div className="h-full bg-success border-r border-background/20" style={{ width: `${pctConsumed}%` }} title={`${t("flanges.contracts.tooltip.consumed")}: ${fmt(consumed)}${unit}`} />
        <div className="h-full bg-warning border-r border-background/20" style={{ width: `${pctPending}%` }} title={`${t("flanges.contracts.tooltip.pending")}: ${fmt(pending)}${unit}`} />
        <div className="h-full bg-muted-foreground/15" style={{ width: `${pctRemaining}%` }} title={`${t("flanges.contracts.tooltip.remaining")}: ${fmt(remaining)}${unit}`} />
      </div>
      <div className="flex justify-between text-[11.5px] mt-2 text-muted-foreground font-medium px-1">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-success shadow-sm inline-block" />{fmt(consumed)}{unit}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-warning shadow-sm inline-block" />{fmt(pending)}{unit}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30 shadow-sm inline-block" />{fmt(remaining)}{unit}</span>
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

// ============================================================
// New Contract Dialog
// ============================================================
function NewContractDialog({ onAdd, contracts, manufacturersDb = [], suppliersDb = [] }: { onAdd: (c: Contract) => void, contracts: Contract[], manufacturersDb?: { id: string, name: string, country: string, region: string }[], suppliersDb?: any[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [country, setCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [volume, setVolume] = useState("");
  const [orderCutOff, setOrderCutOff] = useState("");
  const [productionTime, setProductionTime] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [allowedManufacturersMap, setAllowedManufacturersMap] = useState<Record<string, { id: string, incoterm: string, freightCost: string, moq: string, paymentTerms: string, routes: { id: string, mode: string, description: string, weeks: string }[] }[]>>({});
  const [manufacturerDrafts, setManufacturerDrafts] = useState<Record<string, { id: string, incoterm: string, freightCost: string, moq: string, paymentTerms: string, routes: { id: string, mode: string, description: string, weeks: string }[] }>>({});
  
  const matchedSupplier = suppliersDb?.find(s => s.name === supplier);
  const derivedComponentType = matchedSupplier?.componentType || "flanges";
  
  const addRegion = (r: string) => {
    if (!r || allowedManufacturersMap[r]) return;
    setAllowedManufacturersMap(prev => ({ ...prev, [r]: [] }));
    setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", incoterm: "", freightCost: "", moq: "", paymentTerms: "", routes: [] } }));
  };
  
  const addRouteToDraft = (r: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r] || { id: "", incoterm: "", freightCost: "", moq: "", paymentTerms: "", routes: [] };
      return { ...prev, [r]: { ...draft, routes: [...(draft.routes || []), { id: crypto.randomUUID(), mode: "Sea", description: "", weeks: "" }] } };
    });
  };

  const updateRouteInDraft = (r: string, routeId: string, field: "mode" | "description" | "weeks", val: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r];
      if (!draft) return prev;
      return { ...prev, [r]: { ...draft, routes: draft.routes.map(rt => rt.id === routeId ? { ...rt, [field]: val } : rt) } };
    });
  };

  const removeRouteFromDraft = (r: string, routeId: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r];
      if (!draft) return prev;
      return { ...prev, [r]: { ...draft, routes: draft.routes.filter(rt => rt.id !== routeId) } };
    });
  };

  const updateManufacturerDraft = (r: string, field: "id" | "incoterm" | "freightCost" | "moq" | "paymentTerms" | "routes" | "countryFilter", val: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r] || { id: "", incoterm: "", freightCost: "", moq: "", paymentTerms: "", routes: [] };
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
    setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", incoterm: "", freightCost: "", moq: "", paymentTerms: "", routes: [] } }));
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

  const [diameterGroups, setDiameterGroups] = useState([{
    id: crypto.randomUUID(),
    minDiameter: "0",
    maxDiameter: "5",
    items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }]
  }]);

  const addDiameterGroup = () => {
    setDiameterGroups([...diameterGroups, { id: crypto.randomUUID(), minDiameter: "5", maxDiameter: "10", items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }] }]);
  };

  const removeDiameterGroup = (groupId: string) => {
    if (diameterGroups.length > 1) {
      setDiameterGroups(diameterGroups.filter(g => g.id !== groupId));
    }
  };

  const addGroupItem = (groupId: string) => {
    setDiameterGroups(diameterGroups.map(g => g.id === groupId ? { ...g, items: [...g.items, { id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }] } : g));
  };

  const updateGroupItem = (groupId: string, itemId: string, field: string, value: string) => {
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
    Object.values(allowedManufacturersMap).some(manufacturers => manufacturers.length > 0) &&
    diameterGroups.length > 0 &&
    diameterGroups.every(g => g.minDiameter !== "" && g.maxDiameter !== "" && g.items.length > 0 && g.items.every(item => item.basePrice && item.conditions))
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
    if (!isGlobalIncoterm && !incoterm) missingFields.push("Global Incoterm");
    if (!Object.values(allowedManufacturersMap).some(manufacturers => manufacturers.length > 0)) {
      missingFields.push("Logistics & Allocation (At least one manufacturer must be added)");
    }
    if (diameterGroups.length === 0) {
      missingFields.push("Pricing (At least one diameter group is required)");
    } else {
      const invalidGroup = diameterGroups.some(g => g.minDiameter === "" || g.maxDiameter === "" || g.items.length === 0 || g.items.some(item => !item.basePrice || !item.conditions));
      if (invalidGroup) missingFields.push("Pricing (All diameter groups must have limits and complete conditions)");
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

    const newContract: Contract = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      contractName: `${cleanSupplier}-${yearStr}-${sequenceNum}`,
      supplierName: supplier,
      supplierCountry: country || "XX",
      status: "active",
      year: parseInt(yearStr) || 2026,
      componentType: derivedComponentType,
      targetVolumeKg: derivedComponentType === "door_frames" ? 0 : (parseInt(volume) || 50000),
      consumedVolumeKg: 0,
      targetVolumeSets: derivedComponentType === "door_frames" ? (parseInt(volume) || 500) : 0,
      consumedVolumeSets: 0,
      currencies: diameterGroups.flatMap(g => 
        g.items.map(item => ({
          type: item.type,
          currency: item.currency,
          basePrice: parseFloat(item.basePrice) || 0,
          conditions: item.conditions || "Precio base",
          incoterm: item.incoterm || undefined,
          minDiameter: parseFloat(g.minDiameter) || 0,
          maxDiameter: parseFloat(g.maxDiameter) || 0
        }))
      ),
      primaryCurrency: diameterGroups[0]?.items.find(item => item.type === "Base Price")?.currency || "EUR",
      validFrom: formatDateForSave(validFrom) || "2026-07-01",
      validUntil: formatDateForSave(validUntil) || "2027-06-30",
      productionTimeWeeks: parseInt(productionTime) || 4,
      orderCutOffDate: orderCutOff || undefined,
      ...(isGlobalIncoterm ? { globalIncoterm: incoterm || "FCA" } : {}),
      surcharges: [],
      notes: additionalConditions || undefined,
      allowedManufacturers: Object.entries(allowedManufacturersMap).flatMap(([region, mfs]) => mfs.map(m => ({
        region,
        manufacturerId: m.id,
        moq: m.moq ? parseInt(m.moq) : undefined,
        routes: m.routes?.map(rt => ({ id: crypto.randomUUID(), mode: rt.mode, description: rt.description, transitTimeWeeks: Number(rt.weeks) || rt.weeks })) || [],
        paymentTerms: m.paymentTerms,
        ...(isGlobalIncoterm ? { freightCost: m.freightCost ? parseFloat(m.freightCost) : undefined } : { incoterm: m.incoterm || "FCA", freightCost: m.freightCost ? parseFloat(m.freightCost) : undefined })
      }))),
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
      setSupplier(""); setCountry(""); setVolume(""); setIncoterm("FCA"); setIsGlobalIncoterm(true);
      setDiameterGroups([{ id: crypto.randomUUID(), minDiameter: "0", maxDiameter: "5", items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "" }] }]);
      setHasQuotas(false); setMonthlyQuotas([]);
      setAllowedManufacturersMap({}); setAdditionalConditions(""); setProductionTime("4");
      setSteelGrades([]); setNewGradeInput("");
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
        <div className="p-6 pb-4 border-b border-border shrink-0">
          <DialogTitle className="text-xl">{t("flanges.contracts.new.title")}</DialogTitle>
          <DialogDescription className="text-muted-foreground mt-1.5">{t("flanges.contracts.new.subtitle")}</DialogDescription>
        </div>

        <Tabs defaultValue="general" className="w-full flex flex-col md:flex-row flex-1 overflow-hidden">
          <TabsList className="flex flex-row md:flex-col justify-start h-auto bg-muted/20 md:w-[240px] p-4 border-b md:border-b-0 md:border-r border-border gap-2 overflow-x-auto shrink-0 rounded-none">
            <TabsTrigger value="general" className="justify-start data-[state=active]:bg-primary/10 data-[state=active]:text-primary w-full text-left py-2.5 px-3 rounded-md transition-colors">{t("flanges.contracts.new.tab.general")}</TabsTrigger>
            <TabsTrigger value="pricing" className="justify-start data-[state=active]:bg-primary/10 data-[state=active]:text-primary w-full text-left py-2.5 px-3 rounded-md transition-colors">{t("flanges.contracts.new.tab.pricing")}</TabsTrigger>
            <TabsTrigger value="logistics" className="justify-start data-[state=active]:bg-primary/10 data-[state=active]:text-primary w-full text-left py-2.5 px-3 rounded-md transition-colors">{t("flanges.contracts.new.tab.logistics")}</TabsTrigger>
            <TabsTrigger value="technical" className="justify-start data-[state=active]:bg-primary/10 data-[state=active]:text-primary w-full text-left py-2.5 px-3 rounded-md transition-colors">{t("flanges.contracts.new.tab.technical")}</TabsTrigger>
          </TabsList>

          <div className="flex-1 overflow-y-auto p-6 bg-background">
            <TabsContent value="general" className="m-0 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold flex items-center justify-between">
                    <span>{t("flanges.contracts.new.supplier")} <span className="text-danger">*</span></span>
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
                    className="h-10 rounded-md border border-border bg-background px-3 text-[13px]"
                  >
                    <option value="">{t("flanges.contracts.new.supplierPlaceholder")}</option>
                    {suppliersDb.map(s => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold">Component Type</Label>
                  <div className="flex h-10 w-full rounded-md border border-border bg-muted/30 px-3 py-2 text-[13px] items-center text-muted-foreground font-medium">
                    {supplier ? (derivedComponentType === "door_frames" ? "Door Frame" : "Flange") : "Auto-detected"}
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold">{t("flanges.contracts.new.country")} <span className="text-danger">*</span></Label>
                  <select
                    value={country}
                    onChange={e => setCountry(e.target.value)}
                    className="w-full h-10 rounded-md border border-border bg-background px-3 text-[13px] font-normal disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={!supplier || allowedCountries.length <= 1}
                  >
                    {!supplier && <option value="">{t("flanges.contracts.new.countryPlaceholder")}</option>}
                    {allowedCountries.map((code: any) => (
                      <option key={code} value={code}>{COUNTRY_NAMES[code] || code}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold">{t("flanges.contracts.new.validFrom")} <span className="text-danger">*</span></Label>
                  <Input type="text" placeholder="DD/MM/YYYY" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="h-10 text-[13px]" />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold">{t("flanges.contracts.new.validUntil")} <span className="text-danger">*</span></Label>
                  <Input type="text" placeholder="DD/MM/YYYY" value={validUntil} onChange={e => setValidUntil(e.target.value)} className="h-10 text-[13px]" />
                </div>

                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold flex items-center justify-between">
                    <span>{t("flanges.contracts.new.volume")} <span className="text-danger">*</span></span>
                    <span className="text-muted-foreground text-[11px] uppercase tracking-wider">{derivedComponentType === "door_frames" ? "(Sets)" : "(Tons)"}</span>
                  </Label>
                  <Input type="number" min="0" max="9999999" value={volume} onKeyDown={preventInvalidNumberKeys} onChange={e => { if (e.target.value.length <= 7) setVolume(e.target.value); }} placeholder={t("flanges.contracts.new.volumePlaceholder")} className="h-10 text-[13px]" />
                </div>
                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold">{t("flanges.contracts.new.orderCutOff")}</Label>
                  <select
                    value={orderCutOff}
                    onChange={e => setOrderCutOff(e.target.value)}
                    className="w-full h-10 rounded-md border border-border bg-background px-3 text-[13px] font-normal"
                  >
                    <option value="">{t("flanges.contracts.new.orderCutOffPlaceholder")}</option>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map(day => (
                      <option key={day} value={day.toString()}>{day}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-2">
                  <Label className="text-[13px] font-semibold">{t("flanges.contracts.new.productionTime")} <span className="text-danger">*</span></Label>
                  <Input type="number" min="0" value={productionTime} onKeyDown={preventInvalidNumberKeys} onChange={e => setProductionTime(e.target.value)} placeholder={t("flanges.contracts.new.productionTimePlaceholder")} className="h-10 text-[13px]" />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="pricing" className="m-0 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="space-y-0.5">
                    <Label className="text-[15px] font-bold text-primary">{t("flanges.contracts.new.pricing")} <span className="text-danger">*</span></Label>
                    <p className="text-[13px] text-muted-foreground">{t("flanges.contracts.new.pricingDesc")}</p>
                  </div>
                  <Button type="button" variant="outline" onClick={addDiameterGroup} className="h-9 text-[13px] px-4 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm border-0">
                    <Plus className="w-4 h-4 mr-2" /> {derivedComponentType === "door_frames" ? "Add Quantity Range" : "Add Diameter Range"}
                  </Button>
                </div>
                
                <div className="space-y-5">
                  {diameterGroups.map((group) => (
                    <div key={group.id} className="bg-muted/5 border border-border rounded-xl p-5 shadow-sm">
                      <div className="flex items-center justify-between mb-4 pb-4 border-b border-border/40">
                        <div className="flex items-center gap-3">
                          <Label className="text-[14px] font-bold text-primary uppercase tracking-wide">
                            {derivedComponentType === "door_frames" ? "Quantity Range (Sets)" : "Diameter Range (m)"}
                          </Label>
                          <div className="flex items-center space-x-2 bg-white px-2 py-1 rounded-md border border-border">
                            <Input type="number" min="0" step="0.1" value={group.minDiameter} onChange={e => updateGroupRange(group.id, "minDiameter", e.target.value)} placeholder="Min" className="h-8 w-16 text-[13px] font-medium text-center border-0 bg-transparent p-0 focus-visible:ring-0" />
                            <span className="text-muted-foreground font-bold">-</span>
                            <Input type="number" min="0" step="0.1" value={group.maxDiameter} onChange={e => updateGroupRange(group.id, "maxDiameter", e.target.value)} placeholder="Max" className="h-8 w-16 text-[13px] font-medium text-center border-0 bg-transparent p-0 focus-visible:ring-0" />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button type="button" variant="outline" onClick={() => addGroupItem(group.id)} className="h-8 text-[12px] px-3 bg-white">
                            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Row
                          </Button>
                          {diameterGroups.length > 1 && (
                            <Button type="button" variant="ghost" onClick={() => removeDiameterGroup(group.id)} className="h-8 px-2 text-danger hover:bg-danger/10 hover:text-danger">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="hidden md:grid grid-cols-[160px_90px_120px_1fr_auto] gap-3 px-3 pb-2 mb-2 border-b border-border/40">
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.type")}</div>
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.currency")}</div>
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.cost")}</div>
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.new.cond.col.condition")}</div>
                          <div className="w-10"></div>
                        </div>

                        {group.items.map((item) => {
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
                            <div key={item.id} className="grid grid-cols-[160px_90px_120px_1fr_auto] gap-3 items-start bg-background p-3 rounded-lg border border-border shadow-sm">
                              <div>
                                {currentConditions.includes(item.type) && item.type !== "Custom..." ? (
                                  <select value={item.type} onChange={e => updateGroupItem(group.id, item.id, "type", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/10 px-3 text-[13px] font-medium">
                                    {currentConditions.map(cond => <option key={cond} value={cond}>{getConditionLabel(cond)}</option>)}
                                  </select>
                                ) : (
                                  <div className="relative">
                                    <Input 
                                      value={item.type === "Custom..." ? "" : item.type} 
                                      onChange={e => updateGroupItem(group.id, item.id, "type", e.target.value)} 
                                      placeholder={t("flanges.contracts.new.cond.custom")} 
                                      className="h-10 w-full pr-6 text-[13px] font-medium" 
                                      autoFocus 
                                    />
                                    <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[12px] font-bold" onClick={() => updateGroupItem(group.id, item.id, "type", "Base Price")}>✕</button>
                                  </div>
                                )}
                              </div>
                              <div>
                                {["EUR", "USD", "CNY"].includes(item.currency) ? (
                                  <select value={item.currency} onChange={e => updateGroupItem(group.id, item.id, "currency", e.target.value)} className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px] font-medium">
                                    <option value="EUR">EUR</option>
                                    <option value="USD">USD</option>
                                    <option value="CNY">CNY</option>
                                    <option value="Other">{t("flanges.contracts.new.cond.custom")}</option>
                                  </select>
                                ) : (
                                  <div className="relative">
                                    <Input maxLength={3} value={item.currency === "Other" ? "" : item.currency} onChange={e => updateGroupItem(group.id, item.id, "currency", e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase())} placeholder="XXX" className="h-10 pr-6 text-[13px] uppercase font-bold tracking-widest" autoFocus />
                                    <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[12px] font-bold" onClick={() => updateGroupItem(group.id, item.id, "currency", "EUR")}>✕</button>
                                  </div>
                                )}
                              </div>
                              <div>
                                <Input type="number" step="any" value={item.basePrice} onChange={e => updateGroupItem(group.id, item.id, "basePrice", e.target.value.replace(',', '.'))} placeholder={t("flanges.contracts.new.cond.cost")} className="h-10 text-[13px]" />
                              </div>
                              <div>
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
                                      className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px]"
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
                                    className="h-10 text-[13px]" 
                                  />
                                ) : (
                                  <Input 
                                    value={item.conditions === "Base Price" ? "" : item.conditions} 
                                    onChange={e => updateGroupItem(group.id, item.id, "conditions", e.target.value)} 
                                    placeholder="e.g. Max 2mm buffer included"
                                    className="h-10 text-[13px]" 
                                  />
                                )}
                              </div>
                              {group.items.length > 1 ? (
                                <Button variant="ghost" onClick={() => removeGroupItem(group.id, item.id)} className="h-10 w-10 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-4 h-4" /></Button>
                              ) : <div className="w-10" />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="logistics" className="m-0 space-y-6">
              <div className="grid grid-cols-2 gap-6 bg-muted/5 p-5 rounded-xl border border-border/80">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[14px] font-semibold text-primary">{t("flanges.contracts.new.logistics.incotermGeneral")} {isGlobalIncoterm && <span className="text-danger">*</span>}</Label>
                    <div className="flex items-center space-x-2">
                      <Checkbox id="global-incoterm" checked={isGlobalIncoterm} onCheckedChange={(checked) => setIsGlobalIncoterm(checked as boolean)} />
                      <label htmlFor="global-incoterm" className="text-[12px] font-medium leading-none cursor-pointer">{t("flanges.contracts.new.logistics.defineGlobally")}</label>
                    </div>
                  </div>
                  {isGlobalIncoterm ? (
                    <select value={incoterm} onChange={e => setIncoterm(e.target.value)} className="h-10 rounded-md border border-border bg-background px-3 text-[13px]">
                      <option value="">Seleccionar...</option>
                      {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  ) : (
                    <div className="h-10 flex items-center px-4 border border-dashed border-muted-foreground/30 bg-background rounded-md text-[13px] text-muted-foreground">{t("flanges.contracts.new.logistics.definedIndividually")}</div>
                  )}
                </div>
                
                <div className="grid gap-2">
                  <Label className="text-[14px] font-semibold text-primary">{t("flanges.contracts.new.logistics.quotas")}</Label>
                  <div className="flex items-center space-x-2 h-10">
                    <Checkbox id="hasQuotas" checked={hasQuotas} onCheckedChange={(checked) => setHasQuotas(checked as boolean)} />
                    <label htmlFor="hasQuotas" className="text-[13px] font-medium leading-none cursor-pointer">
                      {t("flanges.contracts.new.logistics.enableQuotas")}
                    </label>
                  </div>
                </div>
              </div>
              
              {hasQuotas && (
                <div className="bg-muted/5 p-5 rounded-xl border border-border/80 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <Label className="text-[14px] font-semibold text-primary">{t("flanges.contracts.new.logistics.monthlyQuotasTitle")}</Label>
                    <Button type="button" variant="outline" onClick={addQuota} className="h-8 text-[12px] px-4 bg-background">
                      <Plus className="w-3.5 h-3.5 mr-1.5" /> {t("flanges.contracts.new.logistics.addMonth")}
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
                        <Label className="absolute -top-2 left-3 bg-background px-1 text-[10px] text-muted-foreground uppercase font-bold tracking-wide">{t("flanges.contracts.new.logistics.maxTonnage")}</Label>
                        <Input type="number" min="0" value={quota.maxTonnage} onChange={e => updateQuota(idx, "maxTonnage", e.target.value)} className="h-10 text-[13px] bg-background" />
                      </div>
                      <Button variant="ghost" onClick={() => removeQuota(idx)} className="h-10 w-10 p-0 shrink-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  ))}
                  {monthlyQuotas.length === 0 && (
                    <p className="text-[13px] text-muted-foreground italic mt-2">{t("flanges.contracts.new.logistics.quotasEmpty")}</p>
                  )}
                </div>
              )}

              <div>
                <Label className="text-[15px] font-bold text-primary block mb-4">{t("flanges.contracts.new.logistics.allowedManufacturers")} <span className="text-danger">*</span></Label>
                <div className="space-y-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full h-10 justify-start px-4 text-[13px] font-medium shadow-sm bg-muted/10 border-border">
                          <Plus className="w-4 h-4 mr-2" /> {t("flanges.contracts.new.addRegion")}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-[400px]">
                        {Object.keys(REGIONS).filter(r => !allowedManufacturersMap[r]).map(r => (
                          <DropdownMenuItem key={r} onClick={() => addRegion(r)} className="cursor-pointer text-[13px]">
                            {r}
                          </DropdownMenuItem>
                        ))}
                        {Object.keys(REGIONS).filter(r => !allowedManufacturersMap[r]).length === 0 && (
                          <DropdownMenuItem disabled className="text-[13px]">No hay más regiones disponibles</DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  {Object.entries(allowedManufacturersMap).map(([r, manufacturers]) => {
                    const draft = manufacturerDrafts[r] || { id: "", incoterm: "", freightCost: "", moq: "", paymentTerms: "", routes: [] };
                    const regionManufacturers = manufacturersDb.filter(m => m.region === r);
                    return (
                    <div key={r} className="p-5 bg-muted/5 rounded-xl border border-border/80 shadow-sm">
                      <div className="flex justify-between items-center mb-4">
                        <span className="text-[15px] font-bold text-primary flex items-center gap-2"><MapPin className="w-4 h-4" /> {r}</span>
                        <button onClick={() => removeRegion(r)} className="text-[12px] text-danger font-semibold hover:underline flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> {t("common.delete")}</button>
                      </div>
                      <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-2 gap-x-4 gap-y-5 bg-background p-4 rounded-lg border border-border/50 shadow-sm items-end">
                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Country</Label>
                            <select value={draft.countryFilter} onChange={e => updateManufacturerDraft(r, "countryFilter", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                              <option value="">Select...</option>
                              {Array.from(new Set(regionManufacturers.map(m => m.country))).sort().map(c => <option key={c} value={c}>{COUNTRY_NAMES[c] || c}</option>)}
                            </select>
                          </div>
                          
                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Manufacturer</Label>
                            <select value={draft.id} onChange={e => updateManufacturerDraft(r, "id", e.target.value)} disabled={!draft.countryFilter} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                              <option value="">{draft.countryFilter ? "Select Manufacturer" : "Select Country First"}</option>
                              {regionManufacturers.filter(m => m.country === draft.countryFilter && !manufacturers.some(x => x.id === m.id)).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                            </select>
                          </div>

                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Min Qty {derivedComponentType === "door_frames" ? "(Sets)" : "(t)"}</Label>
                            <Input type="number" min="0" value={draft.moq} onChange={e => updateManufacturerDraft(r, "moq", e.target.value)} placeholder="0" className="h-10 text-[13px]" />
                          </div>

                          <div className="col-span-full mt-2">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2 block">{t("flanges.contracts.logistics.title")}</Label>
                            {draft.routes && draft.routes.map(rt => (
                              <div key={rt.id} className="grid grid-cols-[100px_1fr_110px_auto] gap-2 mb-2 bg-muted/10 p-2 rounded-md border border-border/50 items-center">
                                <select value={rt.mode} onChange={e => updateRouteInDraft(r, rt.id, "mode", e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-[12px] w-full">
                                  <option value="Sea">{t("flanges.contracts.logistics.mode.sea")}</option>
                                  <option value="Road">{t("flanges.contracts.logistics.mode.road")}</option>
                                  <option value="Train">{t("flanges.contracts.logistics.mode.train")}</option>
                                  <option value="Air">{t("flanges.contracts.logistics.mode.air")}</option>
                                </select>
                                <Input type="text" value={rt.description} onChange={e => updateRouteInDraft(r, rt.id, "description", e.target.value)} placeholder={t("flanges.contracts.logistics.details")} className="h-9 text-[12px] w-full bg-background" />
                                <Input type="text" value={rt.weeks} onChange={e => updateRouteInDraft(r, rt.id, "weeks", e.target.value)} placeholder={t("flanges.contracts.logistics.weeks")} className="h-9 text-[12px] w-full bg-background text-center" />
                                <Button variant="ghost" onClick={() => removeRouteFromDraft(r, rt.id)} className="h-9 w-9 p-0 text-danger hover:text-danger hover:bg-danger/10"><Trash2 className="w-3.5 h-3.5" /></Button>
                              </div>
                            ))}
                            <Button type="button" onClick={() => addRouteToDraft(r)} variant="outline" size="sm" className="h-8 text-[12px] mt-1">{t("flanges.contracts.logistics.add")}</Button>
                          </div>

                          {!isGlobalIncoterm && (
                            <div className="grid gap-1.5">
                              <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Incoterm</Label>
                              <select value={draft.incoterm} onChange={e => updateManufacturerDraft(r, "incoterm", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                                <option value="">Select...</option>
                                {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                              </select>
                            </div>
                          )}

                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Freight Cost {derivedComponentType === "door_frames" ? "(€/Set)" : "(€/kg)"}</Label>
                            <Input 
                              type="number" 
                              min="0" 
                              value={draft.freightCost} 
                              onChange={e => updateManufacturerDraft(r, "freightCost", e.target.value)} 
                              placeholder="0" 
                              className="h-10 text-[13px]" 
                            />
                          </div>

                          <div className="col-span-2 flex items-end gap-3">
                            <select 
                              value={draft.paymentTerms} 
                              onChange={e => updateManufacturerDraft(r, "paymentTerms", e.target.value)} 
                              className="h-10 rounded-md border border-border bg-background px-3 text-[13px] flex-1"
                            >
                              <option value="">Select Payment Term *</option>
                              {PAYMENT_TERMS.map(pt => <option key={pt} value={pt}>{pt}</option>)}
                            </select>
                            <Button variant="secondary" type="button" onClick={() => addManufacturer(r)} disabled={!draft.id || !draft.paymentTerms} className="h-10 px-5 text-[13px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm">{t("common.add" as any) || "Add"}</Button>
                          </div>
                        </div>
                        {manufacturers.length > 0 && (
                          <div className="mt-4 flex flex-col gap-2">
                            {manufacturers.map(m => {
                              const tm = manufacturersDb.find(x => x.id === m.id);
                              return (
                              <div key={m.id} className="flex items-center justify-between bg-background border border-border rounded-lg p-3 px-4 text-[13px] shadow-sm">
                                <div className="flex items-center gap-3">
                                  <div className="bg-primary/10 p-1.5 rounded-md"><Factory className="w-4 h-4 text-primary" /></div>
                                  <span className="font-bold text-[14px]">{tm ? tm.name : m.id}</span>
                                </div>
                                <div className="flex items-center gap-5">
                                  <Badge variant="secondary" className="font-bold text-[11px] h-6 px-2">{m.paymentTerms}</Badge>
                                  <div className="flex items-center gap-2">
                                    {(!isGlobalIncoterm && m.incoterm) && <Badge variant="secondary" className="font-bold text-[11px] h-6 px-2">{m.incoterm}</Badge>}
                                    {m.freightCost && <span className="text-muted-foreground font-semibold">{m.freightCost} {derivedComponentType === "door_frames" ? "€/Set" : "€/kg"}</span>}
                                  </div>
                                  {(m.moq || (m.routes && m.routes.length > 0)) && (
                                    <div className="flex items-center gap-4 border-l border-border pl-5">
                                      {m.moq && <span className="text-muted-foreground"><span className="text-foreground/70 font-semibold">MOQ:</span> {m.moq}{derivedComponentType === "door_frames" ? " Sets" : "t"}</span>}
                                      {m.routes && m.routes.length > 0 && (
                                        <div className="flex flex-col gap-1 mt-1">
                                          {m.routes.map((rt: any, i: number) => (
                                            <span key={i} className="text-muted-foreground text-[11px]">
                                              {rt.mode === "Sea" ? "🚢" : rt.mode === "Road" ? "🚛" : rt.mode === "Train" ? "🚂" : "✈️"} {rt.description ? `${rt.description}: ` : ''}<strong className="text-foreground">{rt.weeks} wks</strong>
                                            </span>
                                          ))}
                                        </div>
                                      )}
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
              <div className="grid gap-2">
                <Label className="text-[14px] font-bold text-primary mb-2 block">{t("flanges.contracts.new.flangeTypes")} <span className="text-danger">*</span></Label>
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
                <Label className="text-[14px] font-bold text-primary mb-3 block">{t("flanges.contracts.new.notes")}</Label>
                <textarea maxLength={1000} value={additionalConditions} onChange={e => setAdditionalConditions(e.target.value)} placeholder={t("flanges.contracts.new.notesPlaceholder")} className="w-full h-28 p-4 rounded-xl border border-border bg-background resize-none text-[13px] shadow-sm leading-relaxed" />
                <div className="text-right mt-1.5">
                  <span className="text-[12px] text-muted-foreground font-medium">{additionalConditions.length} / 1000</span>
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>

        <DialogFooter className="p-4 px-6 border-t border-border shrink-0 bg-muted/10">
          <Button variant="outline" onClick={() => {
            if (supplier || volume || validFrom) {
              if (window.confirm(t("common.confirmCancel") || "Are you sure you want to cancel? Unsaved changes will be lost.")) {
                setOpen(false);
              }
            } else {
              setOpen(false);
            }
          }} disabled={isSaving} className="h-10 px-6 text-[13px] font-medium">{t("common.cancel")}</Button>
          <Button onClick={handleSave} className="h-10 px-8 text-[13px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm gap-2" disabled={isSaving}>
            <Check className="w-4 h-4" /> {isSaving ? "Guardando..." : t("flanges.contracts.new.save")}
          </Button>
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
      toast.success(newStatus === "Eliminado" ? t("flanges.contracts.list.toast.deleted") : "Estado actualizado");
    } catch (e) {
      toast.error("Error al actualizar el estado");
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
      const toastId = toast.loading("Duplicando contrato...");
      const res = await createFlangesContract({ data: cloned });
      cloned.id = res.id;
      setContracts([cloned, ...contracts]);
      toast.success("Contrato duplicado correctamente", { id: toastId });
    } catch (err: any) {
      toast.error(err.message || "Error al duplicar el contrato");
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
  const totalVolumeSets = contracts.filter(c => c.status === "active" && c.componentType === "door_frames").reduce((acc, c) => acc + (c.targetVolumeSets || 0), 0);
  const totalConsumedSets = contracts.filter(c => c.status === "active" && c.componentType === "door_frames").reduce((acc, c) => acc + (c.consumedVolumeSets || 0), 0);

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
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("flanges.contracts.kpi.active")}</p>
          <p className="mt-2 text-3xl font-light text-foreground">{activeCount}</p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-success/5 to-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-success uppercase tracking-wider">Flanges Available</p>
          <p className="mt-2 text-3xl font-light text-success">{new Intl.NumberFormat("en-US").format(totalVolumeTons - totalConsumedTons)}<span className="text-[14px] font-normal text-success/70 ml-1">t</span></p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">Flanges Volume</p>
          <p className="mt-2 text-3xl font-light text-foreground">{new Intl.NumberFormat("en-US").format(totalVolumeTons)}<span className="text-[14px] font-normal text-muted-foreground ml-1">t</span></p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)] flex flex-col gap-2 justify-center">
          <div>
            <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">Door Frames</p>
            <p className="text-xl font-light text-foreground">{new Intl.NumberFormat("en-US").format(totalVolumeSets)}<span className="text-[12px] font-normal text-muted-foreground ml-1">sets (Total)</span></p>
            <p className="text-xl font-light text-success">{new Intl.NumberFormat("en-US").format(totalVolumeSets - totalConsumedSets)}<span className="text-[12px] font-normal text-success/70 ml-1">sets (Avail.)</span></p>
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
                title="Limpiar filtros"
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
                <th className="px-6 py-4 font-semibold">Estado</th>
                <th className="px-4 py-4 font-semibold">Volumen</th>
                <th className="px-4 py-4 font-semibold">Contrato</th>
                <th className="px-4 py-4 font-semibold">Proveedor</th>
                <th className="px-4 py-4 font-semibold">Región</th>
                <th className="px-4 py-4 font-semibold">País</th>
                <th className="px-4 py-4 font-semibold">Fabricantes Destino</th>
                <th className="px-4 py-4 font-semibold">Incoterm</th>
                <th className="px-4 py-4 font-semibold">Vigencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-muted/20">
              {filtered.map((c) => (
                <tr 
                  key={c.id} 
                  onClick={() => navigate({ to: '/flanges/contracts/$id', params: { id: c.id } })}
                  className="hover:bg-muted/10 transition-colors group cursor-pointer"
                >
                  <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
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
                          <Button onClick={(e) => { e.stopPropagation(); }} variant="outline" size="sm" className="h-6 w-7 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10 hover:border-primary/20 transition-all shadow-sm rounded bg-white" title="Duplicar Contrato">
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
                        <Button onClick={(e) => { e.stopPropagation(); updateStatus(c.id, "active"); }} variant="outline" size="sm" className="h-6 w-7 p-0 text-muted-foreground hover:text-success hover:bg-success/10 hover:border-success/20 transition-all shadow-sm rounded bg-white ml-1" title="Restaurar Contrato">
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button onClick={(e) => { e.stopPropagation(); if(window.confirm("¿Estás seguro de que deseas eliminar este contrato?")) updateStatus(c.id, "Eliminado"); }} variant="outline" size="sm" className="h-6 w-7 p-0 text-muted-foreground hover:text-danger hover:bg-danger/10 hover:border-danger/20 transition-all shadow-sm rounded bg-white ml-1" title="Eliminar Contrato">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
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
                    <div className="flex flex-col gap-1">
                      <span className="font-semibold text-foreground text-[14px]">{c.supplierName}</span>
                      <Badge variant="outline" className={cn(
                        "w-fit text-[9px] uppercase tracking-wider",
                        c.componentType === "door_frames" ? "bg-chart-2/10 text-chart-2 border-chart-2/20" : "bg-chart-4/10 text-chart-4 border-chart-4/20"
                      )}>
                        {c.componentType === "door_frames" ? "Door Frame" : "Flange"}
                      </Badge>
                    </div>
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
                    {c.incoterm || <span className="text-primary font-semibold italic text-[11px] bg-primary/5 px-2 py-0.5 rounded-full">Múltiple</span>}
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
                <tr><td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">No se encontraron contratos</td></tr>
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
