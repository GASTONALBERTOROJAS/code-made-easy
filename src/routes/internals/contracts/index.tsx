import { useState, useMemo } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Globe2, Euro, DollarSign, Filter, Calendar, ChevronDown, FilterX, Check, ChevronsUpDown, Factory, MapPin, Trash2 } from "lucide-react";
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { REGIONS, COUNTRY_NAMES } from "@/lib/constants";
import { getEffectiveStatus, type Contract, type MonthlyQuota, INTERNALS_CATEGORIES } from "@/lib/types";
import { getMasterScheduleProjects } from "@/functions/projects";
import { type Project } from "@/lib/types";
import { useI18n } from "@/lib/i18n";


import { getInternalsContracts, createInternalsContract } from "@/functions/internals-contracts";
import { getTowerManufacturers } from "@/functions/projects";
import { getInternalsSuppliers } from "@/functions/internals-suppliers";
import { getComponentCatalog } from "@/functions/internals-catalog";
import { getInternalsLogisticsContracts, getInternalsDemandPoolingAnalysis } from "@/functions/internals-logistics";
import { getInternalsTariffs } from "@/functions/internals-tariffs";
import { NewLogisticsContractDialog } from "./components/NewLogisticsContractDialog";
import { LogisticsContractsSection } from "./components/LogisticsContractsSection";
import { DemandPoolingWorkbench } from "./components/DemandPoolingWorkbench";
import { CustomsForeignTradeSection } from "./components/CustomsForeignTradeSection";
import { NewTariffDialog } from "./components/NewTariffDialog";
import { Truck, Scale, Sparkles, Layers, Box, RotateCcw } from "lucide-react";

export const Route = createFileRoute("/internals/contracts/")({
  loader: async () => {
    const { projects, contracts } = await import("@/functions/internals-contracts").then(m => m.getInternalsDemandProjects());
    const [manufacturersList, suppliersList, catalogRes, logisticsContracts, poolingGroups, tariffs] = await Promise.all([
      getTowerManufacturers(),
      getInternalsSuppliers(),
      getComponentCatalog(),
      getInternalsLogisticsContracts(),
      getInternalsDemandPoolingAnalysis(),
      getInternalsTariffs()
    ]);
    return {
      projects,
      contracts,
      manufacturersList,
      suppliersList,
      catalog: catalogRes?.catalog || [],
      logisticsContracts,
      poolingGroups,
      tariffs
    };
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
    .filter(p => (p.contractAssignments || []).some(a => a.contractId === contract.id))
    .filter(p => ["cao", "pre_release", "pre_approved"].includes(p.status))
    .reduce((sum, p) => {
      const assignment = (p.contractAssignments || []).find(a => a.contractId === contract.id);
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
        <div className="h-full bg-success border-r border-background/20" style={{ width: `${pctConsumed}%` }} title={`${t("internals.contracts.tooltip.consumed" as any)}: ${fmt(consumed)}t`} />
        <div className="h-full bg-warning border-r border-background/20" style={{ width: `${pctPending}%` }} title={`${t("internals.contracts.tooltip.pending" as any)}: ${fmt(pending)}t`} />
        <div className="h-full bg-muted-foreground/15" style={{ width: `${pctRemaining}%` }} title={`${t("internals.contracts.tooltip.remaining" as any)}: ${fmt(remaining)}t`} />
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
  "Quality Grade",
  "Weight",
  "Raw Material Surcharge",
  "Alloy Surcharge",
  "Machining Surcharge",
  "Drilling",
  "Coating / Painting",
  "Custom..."
];

const AVAILABLE_STEEL_GRADES = ["S355M", "S355ML", "S420M", "S460M", "S500M", "S355J2+N", "S355NL"];
const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"];
const PAYMENT_TERMS = ["Net 30 days", "Net 45 days", "Net 60 days", "EOM + 30 days", "EOM + 45 days", "EOM + 60 days", "120 Days after arrival", "Advance Payment", "LC at sight", "Pending assignment"];

// ============================================================
// New Contract Dialog
// ============================================================
function NewContractDialog({ onAdd, contracts, manufacturersDb = [], suppliersDb = [], catalogDb = [] }: { onAdd: (c: Contract) => void, contracts: Contract[], manufacturersDb?: { id: string, name: string, country: string, region: string }[], suppliersDb?: any[], catalogDb?: any[] }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const steps = ["general", "pricing", "logistics"];
  const [supplier, setSupplier] = useState("");
  const [country, setCountry] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [volume, setVolume] = useState("");
  const [orderCutOff, setOrderCutOff] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [productionTime, setProductionTime] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [allowedManufacturersMap, setAllowedManufacturersMap] = useState<Record<string, { id: string, incoterms?: Record<string, string>, freightCosts?: Record<string, string>, moq: string, transitTime: string }[]>>({});
  const [manufacturerDrafts, setManufacturerDrafts] = useState<Record<string, { id: string, countryFilter: string, moq: string, transitTime: string, incoterms: Record<string, string>, freightCosts: Record<string, string>, selectedComponentId: string, selectedIncoterm: string, selectedFreightCosts: Record<number, string>, selectedFreightCurrency: string }>>({});
  
  const addRegion = (r: string) => {
    if (!r || allowedManufacturersMap[r]) return;
    setAllowedManufacturersMap(prev => ({ ...prev, [r]: [] }));
    setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", countryFilter: "", moq: "", transitTime: "", incoterms: {}, freightCosts: {}, selectedComponentId: "", selectedIncoterm: "", selectedFreightCosts: {}, selectedFreightCurrency: "EUR" } }));
  };
  
  const updateManufacturerDraft = (r: string, field: "id" | "countryFilter" | "moq" | "transitTime" | "selectedComponentId" | "selectedIncoterm" | "selectedFreightCurrency", val: any) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r] || { id: "", countryFilter: "", moq: "", transitTime: "", incoterms: {}, freightCosts: {}, selectedComponentId: "", selectedIncoterm: "", selectedFreightCosts: {}, selectedFreightCurrency: "EUR" };
      const updated = { ...draft, [field]: val };
      if (field === "countryFilter") updated.id = "";
      if (field === "selectedIncoterm" && ["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(val)) {
        updated.selectedFreightCosts = {};
      }
      return { ...prev, [r]: updated };
    });
  };

  const updateDraftFreightCost = (r: string, minVol: number, val: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r];
      if (!draft) return prev;
      return { ...prev, [r]: { ...draft, selectedFreightCosts: { ...draft.selectedFreightCosts, [minVol]: val } } };
    });
  };

  const addComponentToDraft = (r: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r];
      if (!draft || !draft.selectedComponentId) return prev;
      // If global incoterm is true, we ignore selectedIncoterm and just use it later, but we still capture it or assume FCA if none
      const incToUse = isGlobalIncoterm ? incoterm : draft.selectedIncoterm;
      if (!isGlobalIncoterm && !incToUse) return prev;

      const newIncoterms = { ...draft.incoterms, [draft.selectedComponentId]: incToUse };
      const newFreight = { ...draft.freightCosts };
      if (!["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(incToUse)) {
        const serializedTiers = Object.entries(draft.selectedFreightCosts).map(([vol, cost]) => ({ minVolume: Number(vol), cost: cost ? `${cost} ${draft.selectedFreightCurrency}` : undefined })).filter(t => t.cost);
        if (serializedTiers.length > 0) {
          newFreight[draft.selectedComponentId] = JSON.stringify(serializedTiers);
        }
      }

      return {
        ...prev,
        [r]: {
          ...draft,
          incoterms: newIncoterms,
          freightCosts: newFreight,
          selectedComponentId: "",
          selectedIncoterm: "",
          selectedFreightCosts: {},
          selectedFreightCurrency: "EUR"
        }
      };
    });
  };

  const removeComponentFromDraft = (r: string, componentId: string) => {
    setManufacturerDrafts(prev => {
      const draft = prev[r];
      if (!draft) return prev;
      const newIncoterms = { ...draft.incoterms };
      const newFreight = { ...draft.freightCosts };
      delete newIncoterms[componentId];
      delete newFreight[componentId];
      return { ...prev, [r]: { ...draft, incoterms: newIncoterms, freightCosts: newFreight } };
    });
  };

  const addManufacturer = (r: string) => {
    const draft = manufacturerDrafts[r];
    if (!draft || !draft.id) return;
    if (Object.keys(draft.incoterms).length === 0) return; // Must have at least one component
    if (allowedManufacturersMap[r]?.some(m => m.id === draft.id)) return;
    setAllowedManufacturersMap(prev => ({ ...prev, [r]: [...prev[r], { id: draft.id, moq: draft.moq, transitTime: draft.transitTime, incoterms: draft.incoterms, freightCosts: draft.freightCosts }] }));
    setManufacturerDrafts(prev => ({ ...prev, [r]: { id: "", countryFilter: "", moq: "", transitTime: "", incoterms: {}, freightCosts: {}, selectedComponentId: "", selectedIncoterm: "", selectedFreightCosts: {}, selectedFreightCurrency: "EUR" } }));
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
  const [additionalConditions, setAdditionalConditions] = useState("");

  const [componentGroups, setComponentGroups] = useState([{
    id: crypto.randomUUID(),
    componentCategory: "Electrical",
    componentName: "",
    items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", minVolume: 0 }]
  }]);

  const addComponentGroup = () => {
    setComponentGroups([...componentGroups, { id: crypto.randomUUID(), componentCategory: "Electrical", componentName: "", items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", minVolume: 0 }] }]);
  };

  const removeComponentGroup = (groupId: string) => {
    if (componentGroups.length > 1) {
      setComponentGroups(componentGroups.filter(g => g.id !== groupId));
    }
  };

  const addGroupItem = (groupId: string) => {
    setComponentGroups(componentGroups.map(g => g.id === groupId ? { ...g, items: [...g.items, { id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", minVolume: 0 }] } : g));
  };

  const updateGroupItem = (groupId: string, itemId: string, field: string, value: string) => {
    setComponentGroups(componentGroups.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          items: g.items.map(item => {
            if (item.id === itemId) {
              const updatedItem = { ...item, [field]: value };
              if (field === "type") {
                if (value !== "Custom...") {
                  updatedItem.conditions = value;
                } else {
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
    setComponentGroups(componentGroups.map(g => g.id === groupId ? { ...g, items: g.items.filter(item => item.id !== itemId) } : g));
  };

  const updateGroupDetails = (groupId: string, field: "componentCategory" | "componentName", value: string) => {
    setComponentGroups(prev => prev.map(g => g.id === groupId ? { ...g, [field]: value } : g));
  };

  const isValid = Boolean(
    supplier.trim() && 
    country && 
    volume && 
    paymentTerms && 
    productionTime && 
    validFrom && 
    validUntil &&
        
    (!isGlobalIncoterm || incoterm) &&
    Object.values(allowedManufacturersMap).some(manufacturers => manufacturers.length > 0) &&
    componentGroups.length > 0 &&
    componentGroups.every(g => g.componentCategory !== "" && g.componentName !== "" && g.items.length > 0 && g.items.every(item => item.basePrice && item.conditions))
  );

  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!isValid) {
      toast.error(t("internals.contracts.new.missingFieldsTitle" as any) || "Missing Fields", {
        description: t("internals.contracts.new.missingFieldsDesc" as any) || "Please fill all required fields"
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

    const newContract: any = {
      id: crypto.randomUUID(),
      contractName: `${cleanSupplier}-${yearStr}-${sequenceNum}`,
      supplierName: supplier,
      supplierCountry: country || "XX",
      status: "active",
      year: parseInt(yearStr) || 2026,
      targetVolumeT: parseInt(volume) || 50000,
      consumedVolumeT: 0,
      currencies: componentGroups.flatMap(g => 
        g.items.map(item => ({
          type: item.type,
          currency: item.currency,
          basePrice: parseFloat(item.basePrice) || 0,
          conditions: item.conditions || "Precio base",
          incoterm: item.incoterm,
          componentCategory: g.componentCategory,
          componentName: g.componentName,
          minDiameter: 0,
          maxDiameter: 9999
        }))
      ),
      primaryCurrency: componentGroups[0]?.items.find(item => item.type === "Base Price")?.currency || "EUR",
      validFrom: formatDateForSave(validFrom) || "2026-07-01",
      validUntil: formatDateForSave(validUntil) || "2027-06-30",
      productionTimeWeeks: parseInt(productionTime) || 4,
      orderCutOffDate: orderCutOff || undefined,
      paymentTerms: paymentTerms || undefined,
      ...(isGlobalIncoterm ? { globalIncoterm: incoterm || "FCA" } : {}),
      surcharges: [],
      notes: additionalConditions || undefined,
      allowedManufacturers: Object.entries(allowedManufacturersMap).flatMap(([region, mfs]) => mfs.map(m => ({
        region,
        manufacturerId: m.id,
        moq: m.moq ? parseInt(m.moq) : undefined,
        transitTime: m.transitTime ? parseInt(m.transitTime) : undefined,
        incoterms: m.incoterms && Object.keys(m.incoterms).length > 0 ? JSON.stringify(m.incoterms) : undefined,
        freightCosts: m.freightCosts && Object.keys(m.freightCosts).length > 0 ? JSON.stringify(m.freightCosts) : undefined
      }))),
      towerModels: [],
      monthlyQuotas: [],
      consumptionHistory: [],
      negotiations: [
        { id: `N-${Date.now()}`, date: new Date().toISOString().slice(0, 10), description: additionalConditions ? `${t("internals.contracts.new.draftCreated" as any)} ${supplier}\n\n${t("internals.contracts.new.additionalNotes" as any)} ${additionalConditions}` : `${t("internals.contracts.new.draftCreated" as any)} ${supplier}`, year: 2026, outcome: "pending" },
      ],
    };

    try {
      setIsSaving(true);
      const res = await createInternalsContract({ data: newContract });
      newContract.id = res.id;
      onAdd(newContract);
      setOpen(false);
      setSupplier(""); setCountry(""); setVolume(""); setIncoterm("FCA"); setIsGlobalIncoterm(true);
      setComponentGroups([{ id: crypto.randomUUID(), componentCategory: "Electrical", componentName: "", items: [{ id: crypto.randomUUID(), currency: "EUR", basePrice: "", type: "Base Price", conditions: "Base Price", incoterm: "", minVolume: 0 }] }]);
      setAllowedManufacturersMap({}); setAdditionalConditions(""); setProductionTime("4"); setPaymentTerms("");
    } catch (e: any) {
      console.error("Save Contract Error:", e);
      toast.error(e?.message || "Error al guardar el contrato en la base de datos.");
    } finally {
      setIsSaving(false);
    }
  };


  const selectedSupplierData = suppliersDb.find(x => x.name === supplier);
  const allowedCountries = (selectedSupplierData?.contacts ? Array.from(new Set(selectedSupplierData.contacts.map((c: any) => c.country))) : []) as string[];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-primary text-primary-foreground gap-2 h-9 text-[13px] shadow-sm font-medium">
          <Plus className="w-4 h-4" /> {t("internals.contracts.new.btn" as any)}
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
          <DialogTitle className="text-2xl font-bold tracking-tight">{t("internals.contracts.new.title" as any)}</DialogTitle>
          <DialogDescription className="text-muted-foreground mt-1 text-[14px]">{t("internals.contracts.new.subtitle" as any)}</DialogDescription>
        </div>

        <Tabs value={steps[activeStep]} onValueChange={(v) => setActiveStep(steps.indexOf(v))} className="w-full flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-8 py-4 bg-background">
            <TabsContent value="general" className="m-0 space-y-8 max-w-3xl">
              {/* SUPPLIER INFORMATION */}
              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">Supplier Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("internals.contracts.new.supplier" as any)} <span className="text-danger">*</span></Label>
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
                      <option value="">{t("internals.contracts.new.supplierPlaceholder" as any)}</option>
                      {suppliersDb.map(s => (
                        <option key={s.id} value={s.name}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("internals.contracts.new.country" as any)} <span className="text-danger">*</span></Label>
                    <select
                      value={country}
                      onChange={e => setCountry(e.target.value)}
                      className="w-full h-10 rounded-md border border-input bg-background px-3 text-[13px] font-normal disabled:opacity-50 disabled:cursor-not-allowed focus:ring-1 focus:ring-primary/30"
                      disabled={!supplier || allowedCountries.length <= 1}
                    >
                      {!supplier && <option value="">{t("internals.contracts.new.countryPlaceholder" as any)}</option>}
                      {allowedCountries.map(code => (
                        <option key={code} value={code}>{COUNTRY_NAMES[code] || code}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* CONTRACT DETAILS */}
              <div className="space-y-5">
                <h3 className="text-[11px] font-bold text-muted-foreground uppercase tracking-widest border-b border-border/60 pb-2">Contract Details</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("internals.contracts.new.validFrom" as any)} <span className="text-danger">*</span></Label>
                    <div className="relative">
                      <Input type="text" placeholder="DD/MM/YYYY" value={validFrom} onChange={e => setValidFrom(e.target.value)} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30 pl-3 pr-10" />
                      <Calendar className="w-4 h-4 text-muted-foreground absolute right-3 top-3" />
                    </div>
                  </div>
                  <div className="grid gap-1.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("internals.contracts.new.validUntil" as any)} <span className="text-danger">*</span></Label>
                    <div className="relative">
                      <Input type="text" placeholder="DD/MM/YYYY" value={validUntil} onChange={e => setValidUntil(e.target.value)} className="h-10 text-[13px] border-input focus:ring-1 focus:ring-primary/30 pl-3 pr-10" />
                      <Calendar className="w-4 h-4 text-muted-foreground absolute right-3 top-3" />
                    </div>
                  </div>
                  <div className="grid gap-1.5 md:col-span-2">
                    <Label className="text-[14px] font-bold text-foreground">{t("internals.contracts.new.paymentTerms" as any)} <span className="text-danger">*</span></Label>
                    <div className="relative max-w-[calc(50%-12px)]">
                      <select value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)} className="w-full h-10 rounded-md border border-input bg-background px-3 text-[13px] font-normal focus:ring-1 focus:ring-primary/30">
                        <option value="">{t("internals.contracts.new.paymentTermsPlaceholder" as any)}</option>
                        {PAYMENT_TERMS.map(pt => (
                          <option key={pt} value={pt}>
                            {pt === "Pending assignment" ? (lang === "en" ? "Pending assignment" : "Pendiente de asignación") : pt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Label className="text-[14px] font-bold text-foreground mb-3 block">{t("internals.contracts.new.notes" as any)}</Label>
                <textarea maxLength={1000} value={additionalConditions} onChange={e => setAdditionalConditions(e.target.value)} placeholder={t("internals.contracts.new.notesPlaceholder" as any)} className="w-full h-28 p-4 rounded-xl border border-input bg-background resize-none text-[13px] shadow-sm leading-relaxed focus:ring-1 focus:ring-primary/30 outline-none" />
              </div>
            </TabsContent>

            <TabsContent value="pricing" className="m-0 space-y-6 max-w-4xl">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="space-y-0.5">
                    <Label className="text-[14px] font-bold text-foreground">{t("internals.contracts.new.pricing" as any)} <span className="text-danger">*</span></Label>
                    <p className="text-[12px] text-muted-foreground">{t("internals.contracts.new.pricingDesc" as any)}</p>
                  </div>
                  <Button type="button" variant="outline" onClick={addComponentGroup} className="h-9 text-[13px] px-4 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm border-0">
                    <Plus className="w-4 h-4 mr-2" /> Add Component
                  </Button>
                </div>
                
                <div className="space-y-5">
                  {componentGroups.map((group) => (
                    <div key={group.id} className="bg-muted/5 border border-border rounded-xl p-5 shadow-sm">
                      <div className="flex items-center justify-between mb-4 pb-4 border-b border-border/40">
                        <div className="flex items-center gap-4 flex-1 mr-4">
                          <div className="grid gap-1.5 flex-1 max-w-[250px]">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Component Category</Label>
                            <select 
                              value={group.componentCategory} 
                              onChange={e => updateGroupDetails(group.id, "componentCategory", e.target.value)}
                              className="h-9 rounded-md border border-border bg-white px-3 text-[13px] shadow-sm font-medium"
                            >
                              <option value="">All Categories</option>
                              {INTERNALS_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                            </select>
                          </div>
                          <div className="grid gap-1.5 flex-1">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Component Name</Label>
                            <select
                              value={group.componentName}
                              onChange={e => {
                                const val = e.target.value;
                                updateGroupDetails(group.id, "componentName", val);
                                const found = catalogDb.find(c => c.name === val);
                                if (found && found.category) {
                                  updateGroupDetails(group.id, "componentCategory", found.category);
                                }
                              }}
                              className="w-full h-9 rounded-md border border-border bg-white px-3 text-[13px]"
                            >
                              <option value="">Select a component...</option>
                              {catalogDb
                                .filter(c => !group.componentCategory || c.category === group.componentCategory)
                                .map(c => (
                                <option key={c.id} value={c.name}>{c.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 mt-5">
                          <Button type="button" variant="outline" onClick={() => addGroupItem(group.id)} className="h-8 text-[12px] px-3 bg-white">
                            <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Row
                          </Button>
                          {componentGroups.length > 1 && (
                            <Button type="button" variant="ghost" onClick={() => removeComponentGroup(group.id)} className="h-8 px-2 text-danger hover:bg-danger/10 hover:text-danger">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="hidden md:grid grid-cols-[1fr_120px_100px_150px_auto] gap-3 px-3 pb-2 mb-2 border-b border-border/40">
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("internals.contracts.new.cond.col.type" as any)}</div>
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">From Vol. (Qty)</div>
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("internals.contracts.new.cond.col.currency" as any)}</div>
                          <div className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">{t("internals.contracts.new.cond.col.cost" as any)}</div>
                          <div className="w-10"></div>
                        </div>

                        {group.items.map((item) => {
                          const PREDEFINED_CONDITIONS_DYNAMIC = ["Base Price", "Custom..."];
                          
                          const getConditionLabel = (cond: string) => {
                            if (cond === "Base Price") return t("internals.contracts.new.cond.base" as any);
                            if (cond === "Custom...") return t("internals.contracts.new.cond.custom" as any);
                            return cond;
                          };

                          return (
                            <div key={item.id} className="grid grid-cols-[1fr_120px_100px_150px_auto] gap-3 items-start bg-background p-3 rounded-lg border border-border shadow-sm">
                              <div>
                                {PREDEFINED_CONDITIONS_DYNAMIC.includes(item.type) && item.type !== "Custom..." ? (
                                  <select value={item.type} onChange={e => updateGroupItem(group.id, item.id, "type", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/10 px-3 text-[13px] font-medium">
                                    {PREDEFINED_CONDITIONS_DYNAMIC.map(cond => <option key={cond} value={cond}>{getConditionLabel(cond)}</option>)}
                                  </select>
                                ) : (
                                  <div className="relative">
                                    <Input 
                                      value={item.type === "Custom..." ? "" : item.type} 
                                      onChange={e => updateGroupItem(group.id, item.id, "type", e.target.value)} 
                                      placeholder={t("internals.contracts.new.cond.custom" as any)} 
                                      className="h-10 w-full pr-6 text-[13px] font-medium" 
                                      autoFocus 
                                    />
                                    <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[12px] font-bold" onClick={() => updateGroupItem(group.id, item.id, "type", "Base Price")}>✕</button>
                                  </div>
                                )}
                              </div>
                              <div>
                              <Input type="number" min="0" value={(item as any).minVolume ?? 0} onChange={e => updateGroupItem(group.id, item.id, "minVolume" as any, parseInt(e.target.value) || 0 as any)} className="h-10 text-[13px] text-center" />
                              </div>
                              <div>
                                {["EUR", "USD", "CNY"].includes(item.currency) ? (
                                  <select value={item.currency} onChange={e => updateGroupItem(group.id, item.id, "currency", e.target.value)} className="h-10 w-full rounded-md border border-border bg-background px-3 text-[13px] font-medium">
                                    <option value="EUR">EUR</option>
                                    <option value="USD">USD</option>
                                    <option value="CNY">CNY</option>
                                    <option value="Other">{t("internals.contracts.new.cond.custom" as any)}</option>
                                  </select>
                                ) : (
                                  <div className="relative">
                                    <Input maxLength={3} value={item.currency === "Other" ? "" : item.currency} onChange={e => updateGroupItem(group.id, item.id, "currency", e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase())} placeholder="Currency" className="h-10 w-full pr-6 text-[13px] uppercase font-bold tracking-widest" autoFocus />
                                    <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[12px] font-bold" onClick={() => updateGroupItem(group.id, item.id, "currency", "EUR")}>✕</button>
                                  </div>
                                )}
                              </div>
                              <div>
                                <Input type="number" value={item.basePrice} onChange={e => updateGroupItem(group.id, item.id, "basePrice", e.target.value)} placeholder={t("internals.contracts.new.cond.cost" as any)} className="h-10 text-[13px]" />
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
              <div className="bg-muted/5 p-5 rounded-xl border border-border/80">
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-[14px] font-bold text-foreground">{t("internals.contracts.new.logistics.incotermGeneral" as any)} {isGlobalIncoterm && <span className="text-danger">*</span>}</Label>
                    <div className="flex items-center space-x-2">
                      <Checkbox id="global-incoterm" checked={isGlobalIncoterm} onCheckedChange={(checked) => setIsGlobalIncoterm(checked as boolean)} />
                      <label htmlFor="global-incoterm" className="text-[12px] font-medium leading-none cursor-pointer">{t("internals.contracts.new.logistics.defineGlobally" as any)}</label>
                    </div>
                  </div>
                  {isGlobalIncoterm ? (
                    <select value={incoterm} onChange={e => setIncoterm(e.target.value)} className="h-10 rounded-md border border-border bg-background px-3 text-[13px]">
                      <option value="">Seleccionar...</option>
                      {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                    </select>
                  ) : (
                    <div className="h-10 flex items-center px-4 border border-dashed border-muted-foreground/30 bg-background rounded-md text-[13px] text-muted-foreground">{t("internals.contracts.new.logistics.definedIndividually" as any)}</div>
                  )}
                </div>
              </div>
              
              <div>
                <Label className="text-[14px] font-bold text-foreground block mb-4">{t("internals.contracts.new.logistics.allowedManufacturers" as any)} <span className="text-danger">*</span></Label>
                <div className="space-y-4">
                  <select onChange={e => { addRegion(e.target.value); e.target.value = ""; }} className="w-full h-10 rounded-lg border border-border bg-muted/10 px-4 text-[13px] font-medium shadow-sm">
                    <option value="">{t("internals.contracts.new.addRegion" as any)}</option>
                    {Object.keys(REGIONS).filter(r => !allowedManufacturersMap[r]).map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                  {Object.entries(allowedManufacturersMap).map(([r, manufacturers]) => {
                    const draft = manufacturerDrafts[r] || { id: "", countryFilter: "", incoterm: "", freightCost: "", moq: "", transitTime: "" };
                    const regionManufacturers = manufacturersDb.filter(m => m.region === r);
                    return (
                    <div key={r} className="p-5 bg-muted/5 rounded-xl border border-border/80 shadow-sm">
                      <div className="flex justify-between items-center mb-4">
                        <span className="text-[14px] font-bold text-foreground flex items-center gap-2"><MapPin className="w-4 h-4" /> {r}</span>
                        <button onClick={() => removeRegion(r)} className="text-[12px] text-danger font-semibold hover:underline flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> {t("common.delete")}</button>
                      </div>
                      <div className="flex flex-col gap-3">
                        <div className="grid grid-cols-[1.5fr_2fr_120px] gap-x-4 gap-y-5 bg-background p-4 rounded-lg border border-border/50 shadow-sm items-end">
                          <div className="grid gap-1.5">
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Country</Label>
                            <select value={draft.countryFilter} onChange={e => updateManufacturerDraft(r, "countryFilter", e.target.value)} className="h-10 w-full rounded-md border border-border bg-muted/5 px-3 text-[13px]">
                              <option value="">Select...</option>
                              {Array.from(new Set(regionManufacturers.map(m => m.country))).sort().map(c => <option key={c} value={c}>{c}</option>)}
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
                            <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Transit (weeks)</Label>
                            <Input type="number" min="0" value={draft.transitTime} onChange={e => updateManufacturerDraft(r, "transitTime", e.target.value)} placeholder="0" className="h-10 text-[13px]" />
                          </div>

                          {Object.keys(draft.incoterms).length > 0 && (
                            <div className="col-span-full mt-2 border-t border-border/50 pt-4">
                              <Label className="text-[12px] font-bold text-muted-foreground uppercase tracking-wider block mb-3">Components to Supply</Label>
                              <div className="flex flex-col gap-2">
                                {Object.entries(draft.incoterms).map(([compId, inc]) => {
                                  const compName = componentGroups.find(c => c.id === compId)?.componentName || "Unknown Component";
                                  const freightRaw = draft.freightCosts[compId];
                                  let freightDisplay: React.ReactNode = null;
                                  if (freightRaw) {
                                    try {
                                      const parsed = JSON.parse(freightRaw);
                                      freightDisplay = (
                                        <div className="flex gap-1.5 flex-wrap">
                                          {parsed.map((t: any) => (
                                            <Badge key={t.minVolume} variant="outline" className="text-[10px] font-bold border-border bg-background">{`+${t.minVolume}: ${t.cost}`}</Badge>
                                          ))}
                                        </div>
                                      );
                                    } catch(e) {
                                      freightDisplay = <span className="font-bold text-foreground/80">{freightRaw}</span>;
                                    }
                                  }
                                  return (
                                    <div key={compId} className="flex items-center justify-between bg-muted/30 p-2 px-3 rounded-md border border-border/50 text-[13px]">
                                      <span className="font-medium">{compName}</span>
                                      <div className="flex items-center gap-4">
                                        {(!isGlobalIncoterm && inc) && <Badge variant="secondary" className="font-bold text-[11px] h-6 px-2">{inc}</Badge>}
                                        {freightDisplay}
                                        <button onClick={() => removeComponentFromDraft(r, compId)} className="text-danger p-1 hover:bg-danger/10 rounded-md transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="col-span-full mt-2 border-t border-border/50 pt-4 bg-muted/10 p-3 rounded-lg border border-dashed">
                            <Label className="text-[12px] font-bold text-primary uppercase tracking-wider block mb-3 flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Add Component to Manufacturer</Label>
                            <div className="flex items-end gap-3">
                              <div className="flex-1 grid gap-1.5">
                                <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Component</Label>
                                <select value={draft.selectedComponentId} onChange={e => updateManufacturerDraft(r, "selectedComponentId", e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px]">
                                  <option value="">Select...</option>
                                  {componentGroups.filter(g => !draft.incoterms[g.id]).map(g => (
                                    <option key={g.id} value={g.id}>{g.componentName || "Unnamed Component"}</option>
                                  ))}
                                </select>
                              </div>

                              {!isGlobalIncoterm && (
                                <div className="w-[130px] shrink-0 grid gap-1.5">
                                  <Label className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Incoterm</Label>
                                  <select value={draft.selectedIncoterm} onChange={e => updateManufacturerDraft(r, "selectedIncoterm", e.target.value)} className="h-9 w-full rounded-md border border-border bg-background px-3 text-[13px]">
                                    <option value="">Select...</option>
                                    {INCOTERMS.map(i => <option key={i} value={i}>{i}</option>)}
                                  </select>
                                </div>
                              )}

                              {(!isGlobalIncoterm ? !["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(draft.selectedIncoterm) && draft.selectedIncoterm !== "" : !["DAP", "DDP", "CPT", "CIP", "CIF", "CFR"].includes(incoterm) && incoterm !== "") && (
                                <div className="w-[200px] shrink-0 grid gap-1.5 bg-background p-1.5 rounded-md border border-border">
                                  <div className="flex items-center justify-between px-1">
                                    <Label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Freight Tiers</Label>
                                    {["EUR", "USD", "CNY", "INR"].includes(draft.selectedFreightCurrency) ? (
                                      <select value={draft.selectedFreightCurrency} onChange={e => updateManufacturerDraft(r, "selectedFreightCurrency", e.target.value)} className="h-5 text-[9px] font-bold bg-muted/20 border border-border rounded-sm px-1 cursor-pointer">
                                        <option value="EUR">€ EUR</option>
                                        <option value="USD">$ USD</option>
                                        <option value="CNY">¥ CNY</option>
                                        <option value="INR">₹ INR</option>
                                        <option value="Other">Custom...</option>
                                      </select>
                                    ) : (
                                      <div className="relative h-5 w-[50px]">
                                        <Input maxLength={3} value={draft.selectedFreightCurrency === "Other" ? "" : draft.selectedFreightCurrency} onChange={e => updateManufacturerDraft(r, "selectedFreightCurrency", e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase())} placeholder="CUR" className="h-full w-full text-[9px] px-1 uppercase font-bold tracking-widest border border-border bg-background shadow-none" autoFocus />
                                        <button type="button" className="absolute right-0.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[9px] font-bold" onClick={() => updateManufacturerDraft(r, "selectedFreightCurrency", "EUR")}>✕</button>
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex flex-col gap-1.5">
                                    {(componentGroups.find(g => g.id === draft.selectedComponentId)?.items.filter(i => i.type === "Base Price").map(i => (i as any).minVolume ?? 0).sort((a: number,b: number) => a-b) || [0]).map(minVol => (
                                      <div key={minVol} className="flex items-center gap-1.5">
                                        <Badge variant="outline" className="w-[60px] justify-center text-[9px] h-6 shrink-0 bg-muted/10 font-medium">+{minVol} qty</Badge>
                                        <Input type="number" min="0" value={draft.selectedFreightCosts[minVol] || ""} onChange={e => updateDraftFreightCost(r, minVol, e.target.value)} placeholder="0" className="h-6 w-full text-[11px] px-2 bg-background border-border" />
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              <Button variant="outline" type="button" onClick={() => addComponentToDraft(r)} disabled={!draft.selectedComponentId || (!isGlobalIncoterm && !draft.selectedIncoterm)} className="h-9 px-4 shrink-0 text-[12px] font-bold border-primary text-primary hover:bg-primary/5 shadow-sm">Add</Button>
                            </div>
                          </div>

                          <div className="col-span-full mt-2">
                            <Button variant="secondary" type="button" onClick={() => addManufacturer(r)} disabled={!draft.id || Object.keys(draft.incoterms).length === 0} className="h-10 w-full text-[13px] font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm">Save Factory Configuration</Button>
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
                                  <div className="flex flex-col gap-1.5 min-w-[200px]">
                                    {m.incoterms && Object.keys(m.incoterms).length > 0 && (
                                      <div className="text-[12px] flex flex-col gap-1.5">
                                        {Object.entries(m.incoterms).map(([compID, inc]) => {
                                          const compName = componentGroups.find(c => c.id === compID)?.componentName;
                                          if (!compName) return null;
                                          const cost = m.freightCosts?.[compID];
                                          return (
                                            <div key={compID} className="flex items-center justify-between gap-3 bg-muted/20 px-2 py-1 rounded">
                                              <span className="font-medium truncate max-w-[120px]" title={compName}>{compName}</span>
                                              <div className="flex items-center gap-2 shrink-0">
                                                {(!isGlobalIncoterm && inc) && <Badge variant="outline" className="text-[10px] h-5 px-1.5 py-0">{inc}</Badge>}
                                                {cost && <span className="font-bold text-foreground/80 text-[11px]">{cost as string}</span>}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                  {m.transitTime && (
                                    <div className="flex items-center gap-4 border-l border-border pl-5">
                                      <span className="text-muted-foreground"><span className="text-foreground/70 font-semibold">Transit:</span> {m.transitTime} weeks</span>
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
            {activeStep > 0 ? "Back" : t("common.cancel")}
          </Button>

          {activeStep < steps.length - 1 ? (
            <Button onClick={() => setActiveStep(activeStep + 1)} className="h-10 px-8 text-[13px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
              Next Step
            </Button>
          ) : (
            <Button onClick={handleSave} className="h-10 px-8 text-[13px] font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm gap-2" disabled={isSaving}>
              <Check className="w-4 h-4" /> {isSaving ? "Guardando..." : t("internals.contracts.new.save" as any)}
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
// Contracts List // ============================================================
// MAIN ROUTE COMPONENT
// ============================================================
function ContractsList() {
  const { t } = useI18n();
  const router = useRouter();
  const {
    projects: loadedProjects,
    contracts: loadedContracts,
    manufacturersList,
    suppliersList,
    catalog,
    logisticsContracts: loadedLogisticsContracts = [],
    poolingGroups: loadedPoolingGroups = [],
    tariffs: loadedTariffs = []
  } = Route.useLoaderData();
  const projects = loadedProjects as unknown as Project[];
  
  const [activeSubModule, setActiveSubModule] = useState<"supply" | "logistics" | "pooling" | "customs">("supply");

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

  const updateStatus = (id: string, newStatus: string) => {
    setContracts(contracts.map(c => c.id === id ? { ...c, status: newStatus as any } : c));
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
  const totalConsumed = contracts.filter(c => c.status === "active").reduce((acc, c) => acc + c.consumedVolumeT, 0);

  const statusColor: Record<string, string> = {
    active: "bg-success/10 text-success border-success/30",
    expired: "bg-muted text-muted-foreground",
    negotiating: "bg-warning/10 text-warning border-warning/30",
    draft: "bg-info/10 text-info border-info/30",
    consumed: "bg-destructive/10 text-destructive border-destructive/30",
    inactive: "bg-secondary/20 text-secondary-foreground border-secondary/30",
  };

  const renderActions = () => {
    if (activeSubModule === "supply") {
      return (
        <NewContractDialog
          onAdd={c => setContracts([...contracts, c])}
          contracts={contracts}
          manufacturersDb={manufacturers}
          suppliersDb={suppliersList as any[]}
          catalogDb={catalog as any[]}
        />
      );
    }
    if (activeSubModule === "logistics") {
      return (
        <NewLogisticsContractDialog
          supplyContracts={contracts}
          onContractCreated={() => router.invalidate()}
        />
      );
    }
    if (activeSubModule === "customs") {
      return <NewTariffDialog onSaved={() => router.invalidate()} />;
    }
    return (
      <Button
        variant="outline"
        className="h-9 gap-1.5 text-[13px] border-border hover:bg-muted"
        onClick={() => router.invalidate()}
      >
        <RotateCcw className="h-4 w-4" /> Refresh Pooling
      </Button>
    );
  };

  return (
    <PageShell
      title={
        activeSubModule === "supply"
          ? t("internals.contracts.title" as any)
          : activeSubModule === "logistics"
          ? "Logistics Contracts & Volume Tiers"
          : activeSubModule === "pooling"
          ? "Cross-Project Demand Pooling & Logistics Savings"
          : "Foreign Trade & Customs Duties (María Luisa)"
      }
      subtitle={
        activeSubModule === "supply"
          ? t("internals.contracts.subtitle" as any)
          : activeSubModule === "logistics"
          ? "Negotiated forwarder routes, Incoterms, factory vs direct-to-site dispatch, and quantity discount brackets."
          : activeSubModule === "pooling"
          ? "Combine identical internals packages across concurrent projects to reach higher volume brackets and calculate € savings."
          : "Maintain import tariffs, antidumping duties, and customs clearance fees applied during conversion/project costing."
      }
      actions={renderActions()}
    >
      {/* Sub-module Navigation Bar */}
      <div className="flex flex-wrap items-center gap-2 mb-6 p-1.5 bg-muted/20 rounded-2xl w-fit border border-border/50">
        <button
          onClick={() => setActiveSubModule("supply")}
          className={`h-10 px-4 rounded-xl text-[13px] font-semibold flex items-center gap-2 transition-all ${
            activeSubModule === "supply"
              ? "bg-white text-primary shadow-xs font-bold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Box className="h-4 w-4" />
          <span>Supply Contracts (EXWORKS)</span>
          <Badge variant="secondary" className="ml-1 text-[11px] px-1.5 py-0 h-5 font-mono">
            {contracts.length}
          </Badge>
        </button>

        <button
          onClick={() => setActiveSubModule("logistics")}
          className={`h-10 px-4 rounded-xl text-[13px] font-semibold flex items-center gap-2 transition-all ${
            activeSubModule === "logistics"
              ? "bg-white text-primary shadow-xs font-bold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Truck className="h-4 w-4" />
          <span>Logistics Agreements</span>
          <Badge variant="secondary" className="ml-1 text-[11px] px-1.5 py-0 h-5 font-mono">
            {loadedLogisticsContracts.length}
          </Badge>
        </button>

        <button
          onClick={() => setActiveSubModule("pooling")}
          className={`h-10 px-4 rounded-xl text-[13px] font-semibold flex items-center gap-2 transition-all ${
            activeSubModule === "pooling"
              ? "bg-white text-success shadow-xs font-bold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Layers className="h-4 w-4 text-success" />
          <span>Demand Pooling & Savings</span>
          <span className="ml-1 bg-success/15 text-success font-bold text-[10.5px] px-2 py-0.5 rounded-full font-mono">
            Volume Discount
          </span>
        </button>

        <button
          onClick={() => setActiveSubModule("customs")}
          className={`h-10 px-4 rounded-xl text-[13px] font-semibold flex items-center gap-2 transition-all ${
            activeSubModule === "customs"
              ? "bg-white text-primary shadow-xs font-bold"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Scale className="h-4 w-4" />
          <span>Foreign Trade (María Luisa)</span>
          <Badge variant="secondary" className="ml-1 text-[11px] px-1.5 py-0 h-5 font-mono">
            {loadedTariffs.length}
          </Badge>
        </button>
      </div>

      {activeSubModule === "supply" && (
        <>
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("internals.contracts.kpi.active" as any)}</p>
          <p className="mt-2 text-3xl font-light text-foreground">{activeCount}</p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-gradient-to-br from-success/5 to-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-success uppercase tracking-wider">{t("internals.contracts.kpi.available" as any)}</p>
          <p className="mt-2 text-3xl font-light text-success">{new Intl.NumberFormat("en-US").format(totalVolume - totalConsumed)}<span className="text-[14px] font-normal text-success/70 ml-1">t</span></p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("internals.contracts.kpi.volume" as any)}</p>
          <p className="mt-2 text-3xl font-light text-foreground">{new Intl.NumberFormat("en-US").format(totalVolume)}<span className="text-[14px] font-normal text-muted-foreground ml-1">t</span></p>
        </Card>
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white transition-all hover:shadow-[var(--shadow-md)]">
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{t("internals.contracts.kpi.consumed" as any)}</p>
          <p className="mt-2 text-3xl font-light text-foreground">{new Intl.NumberFormat("en-US").format(totalConsumed)}<span className="text-[14px] font-normal text-muted-foreground ml-1">t</span></p>
        </Card>
      </div>

      <Card className="p-0 border-0 rounded-2xl shadow-[var(--shadow-card)] bg-white overflow-hidden">
        {/* Toolbar */}
        <div className="px-6 py-5 border-b border-muted/50 flex flex-wrap items-center gap-3">
          <div className="relative w-[280px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("internals.contracts.searchPlaceholder" as any)} className="pl-9 h-10 text-[13.5px] bg-muted/20 border-0 shadow-none focus-visible:ring-1 focus-visible:ring-primary/30 rounded-xl" />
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
              title={t("internals.contracts.filter.status" as any)}
              options={[
                { label: t("internals.contracts.status.active" as any), value: "active" },
                { label: t("internals.contracts.status.negotiating" as any), value: "negotiating" },
                { label: t("internals.contracts.status.draft" as any), value: "draft" },
                { label: t("internals.contracts.status.expired" as any), value: "expired" },
                { label: t("internals.contracts.status.consumed" as any), value: "consumed" },
                { label: t("internals.contracts.status.inactive" as any), value: "inactive" },
              ]}
              selected={filterStatuses}
              onChange={setFilterStatuses}
            />
            <MultiSelectFilter 
              title={t("internals.contracts.filter.year" as any)}
              options={years.map(y => ({ label: y.toString(), value: y.toString() }))}
              selected={filterYears}
              onChange={setFilterYears}
            />
            <MultiSelectFilter 
              title={t("internals.contracts.filter.region" as any)}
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
                <th className="px-6 py-4 font-semibold">{t("internals.contracts.table.state" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.volume" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.contract" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.supplier" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.region" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.country" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.destination" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.incoterm" as any)}</th>
                <th className="px-4 py-4 font-semibold">{t("internals.contracts.table.validity" as any)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-muted/20">
              {filtered.map((c) => (
                <tr 
                  key={c.id} 
                  onClick={() => navigate({ to: '/internals/contracts/$id', params: { id: c.id } })}
                  className="hover:bg-muted/10 transition-colors group cursor-pointer"
                >
                  <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="outline-none">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide cursor-pointer hover:opacity-80 transition-opacity ${statusColor[getEffectiveStatus(c)] || ""}`}>
                          {t(`internals.contracts.status.${getEffectiveStatus(c)}` as any)}
                        </span>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "draft")}>
                          <span className="text-info font-medium">{t("internals.contracts.status.draft" as any)}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "negotiating")}>
                          <span className="text-warning font-medium">{t("internals.contracts.status.negotiating" as any)}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "active")}>
                          <span className="text-success font-medium">{t("internals.contracts.status.active" as any)}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "consumed")}>
                          <span className="text-destructive font-medium">{t("internals.contracts.status.consumed" as any)}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "expired")}>
                          <span className="text-muted-foreground font-medium">{t("internals.contracts.status.expired" as any)}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => updateStatus(c.id, "inactive")}>
                          <span className="text-secondary-foreground font-medium">{t("internals.contracts.status.inactive" as any)}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                  <td className="px-4 py-4">
                    <div className="w-[280px]">
                      <ContractBar contract={c} projects={projects} />
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col gap-1 items-start">
                      <span className="font-mono bg-muted/30 px-2 py-1.5 rounded text-[12px] font-semibold tracking-tight">{c.contractName || c.id}</span>
                      {(c.paymentTerms === "Pending assignment" || c.paymentTerms === "Pending assignment") && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-600 border border-amber-500/30 whitespace-nowrap">
                          ⚠️ {t("internals.contracts.badge.pendingPayment" as any)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-semibold text-foreground text-[14px]">{c.supplierName}</div>
                    {(() => {
                      const linkedLogistics = loadedLogisticsContracts.filter(
                        l => l.supplyContractId === c.id || l.supplierName.toLowerCase() === c.supplierName.toLowerCase()
                      );
                      if (linkedLogistics.length === 0) return null;
                      return (
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                            <Truck className="h-3 w-3" /> {linkedLogistics.length} logistics route{linkedLogistics.length > 1 ? "s" : ""}
                          </span>
                        </div>
                      );
                    })()}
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
                    {c.incoterm || <span className="text-primary font-semibold italic text-[11px] bg-primary/5 px-2 py-0.5 rounded-full">{t("internals.contracts.table.multiple" as any)}</span>}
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
                <tr><td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">{t("internals.contracts.table.empty" as any)}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Legend */}
        <div className="px-6 py-4 border-t border-muted/30 bg-muted/5 flex items-center gap-6 text-[12px] font-medium text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-success shadow-sm" />{t("internals.contracts.legend.consumed" as any)}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-warning shadow-sm" />{t("internals.contracts.legend.pending" as any)}</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/20 shadow-sm" />{t("internals.contracts.legend.remaining" as any)}</span>
        </div>
      </Card>
      </>
    )}

    {activeSubModule === "logistics" && (
      <LogisticsContractsSection
        logisticsContracts={loadedLogisticsContracts}
        onOpenNewDialog={() => {}}
      />
    )}

    {activeSubModule === "pooling" && (
      <DemandPoolingWorkbench poolingGroups={loadedPoolingGroups} />
    )}

    {activeSubModule === "customs" && (
      <CustomsForeignTradeSection tariffs={loadedTariffs} />
    )}
    </PageShell>
  );
}
