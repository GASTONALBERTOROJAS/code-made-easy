import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { useState, useEffect, lazy, Suspense, Fragment } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { getConversionManufacturers } from "@/functions/conversion-manufacturers";
import { getConversionProjects } from "@/functions/conversion-projects";
import { getSteelContracts } from "@/functions/steel-contracts";
import { ConversionManufacturersTab } from "@/components/conversion/manufacturers-tab";
import { useI18n } from "@/lib/i18n";
import { 
  CheckCircle2, XCircle, FileText, Factory, Wrench, ClipboardList, Clock, 
  Filter, BarChart3, TrendingUp, Globe, Activity, Award, ArrowUpRight, 
  Plus, AlertTriangle, Send, Mail
} from "lucide-react";
import type { MapProject } from "@/components/project-map";

// Lazy load ProjectMap to avoid SSR Leaflet window errors
const ProjectMap = lazy(() =>
  import("@/components/project-map").then((m) => ({ default: m.ProjectMap }))
);

// Types
interface Manufacturer {
  id: string;
  name: string;
  country: string;
  region: string;
  notes?: string;
  active: boolean;
  contacts?: any[];
}

interface Capability {
  manufacturerId: string;
  totalSections: number;
  assignedSections: number;
  supportedModels: string[];
}

export interface RfqItem {
  id: string;
  name: string;
  qty: number | string;
  type?: "steel" | "flanges" | "doorframes" | "internals" | "extra";
  logisticsCost?: number;
  unitPrice?: number;
  totalPrice?: number;
  currency?: string;
}

export interface RfqConversionItem {
  id: string;
  name: string;
}

interface Rfq {
  id: string;
  project: string;
  manufacturer: string;
  status: string; // 'Cotizado', 'Pendiente', 'Rechazado', 'En Re-negociación'
  capable: boolean | null;
  date: string;
  rejectionReason?: string; // 'capacity', 'costs', 'leadTime'
  model?: string;
  qty?: number;
  steel?: number;
  flanges?: number;
  steelProvider?: string;
  steelContract?: string;
  logisticsCostLadder?: number;
  logisticsCostPlatform?: number;
  logisticsCostLift?: number;
  consolidatedBOM?: RfqItem[];
  conversionItems?: RfqConversionItem[];
}

interface Project {
  name: string;
  model: string;
  qty: number;
  steel: number;
  flanges: number;
  steelProvider: string;
  steelContract: string;
  steelCosts?: { name: string; unitPrice: number, currency?: string }[];
  flangesCosts?: { name: string; unitPrice: number, currency?: string }[];
  doorFramesCosts?: { name: string; unitPrice: number, currency?: string }[];
  internalsCosts?: { componentName: string; name: string; unitPrice: number, currency?: string }[];
  towerBOM?: any[];
  logisticsCostLadder: number;
  logisticsCostPlatform: number;
  logisticsCostLift: number;
  complete: boolean;
}

const getCurrencySymbol = (cur: string) => {
  if(cur === 'USD') return '$';
  if(cur === 'EUR') return '€';
  return cur;
};

// Initial Data Mock
export const BASE_CONVERSION_ITEMS = [
  "Material: Ventilation Frame",
  "Material: Oil Platform",
  "Material: Bushings & Brackets",
  "Material: Welding Consumables",
  "Labour: Cutting & Bevelling",
  "Labour: Rolling",
  "Welding: Longitudinal",
  "Assembly: Can & Flange",
  "Welding: Circumferential (Inside)",
  "Welding: Circumferential (Outside)",
  "Assembly: Bushings",
  "Welding: Bushing TIG Dressing",
  "Assembly: Door Frame",
  "Assembly: Ventilation Frame",
  "Assembly: Oil Platform",
  "QC: Measurement & Final Inspection",
  "Material: Painting",
  "Labour: Blasting",
  "Labour: Specialized Cleaning (NC112)",
  "Labour: Painting",
  "Assembly: Tower Internals",
  "Logistics: Transport Tools Mounting",
  "Overhead: Financial Costs",
  "Overhead: Mark-up & Profit"
];

const initialCapabilities: Capability[] = [];

const initialRfqs: Rfq[] = [];

export const Route = createFileRoute("/conversion")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "dashboard",
    };
  },
  loader: async () => {
    const [dbManufacturers, allProjects, steelContractsDB] = await Promise.all([
      getConversionManufacturers().catch(() => []),
      getConversionProjects().catch(() => []),
      getSteelContracts().catch(() => []),
    ]);
    return { dbManufacturers, allProjects, steelContractsDB };
  },
  component: ConversionPage,
});

function ConversionPage() {
  const location = useLocation();
  const search = Route.useSearch() as any;
  const tab = search?.tab || "dashboard";
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  const { dbManufacturers, allProjects, steelContractsDB } = Route.useLoaderData();
  
  const projectsDB: Project[] = (allProjects || []).map((p: any) => {
    const primarySteel = p.steelAssignments?.[0]?.contractDetails;
    const primaryFlanges = p.flangesAssignments?.[0]?.contractDetails;
    const primaryDoorFrames = p.doorFramesAssignments?.[0]?.contractDetails;
    const primaryInternals = p.internalsAssignments?.[0]?.contractDetails;
    
    const steelCosts = [];
    if (primarySteel) {
      const pCurrency = primarySteel.currencies?.[0]?.currency || "EUR";
      steelCosts.push({ name: `Base Price`, unitPrice: Number(primarySteel.currencies?.[0]?.basePrice || 0), currency: pCurrency });
      primarySteel.surcharges?.forEach((s: any) => {
        steelCosts.push({ name: `Surcharge: ${s.type}`, unitPrice: Number(s.amount || 0), currency: s.currency || pCurrency });
      });
      if (primarySteel.specificLogistics?.freightCost) {
        steelCosts.push({ name: `Freight`, unitPrice: Number(primarySteel.specificLogistics.freightCost), currency: pCurrency });
      }
    }
    
    const flangesCosts = [];
    const doorFramesCosts: any[] = [];
    if (primaryFlanges) {
      const pCurrency = primaryFlanges.currencies?.[0]?.currency || "EUR";
      flangesCosts.push({ name: `Base Price`, unitPrice: Number(primaryFlanges.currencies?.[0]?.basePrice || 0), currency: pCurrency });
      primaryFlanges.surcharges?.forEach((s: any) => {
        flangesCosts.push({ name: `Surcharge: ${s.type}`, unitPrice: Number(s.amount || 0), currency: s.currency || pCurrency });
      });
      if (primaryFlanges.specificLogistics?.freightCost) {
        flangesCosts.push({ name: `Freight`, unitPrice: Number(primaryFlanges.specificLogistics.freightCost), currency: pCurrency });
      }
    }

    if (primaryDoorFrames) {
      const pCurrency = primaryDoorFrames.currencies?.[0]?.currency || "EUR";
      doorFramesCosts.push({ name: `Base Price`, unitPrice: Number(primaryDoorFrames.currencies?.[0]?.basePrice || 0), currency: pCurrency });
      primaryDoorFrames.surcharges?.forEach((s: any) => {
        doorFramesCosts.push({ name: `Surcharge: ${s.type}`, unitPrice: Number(s.amount || 0), currency: s.currency || pCurrency });
      });
      if (primaryDoorFrames.specificLogistics?.freightCost) {
        doorFramesCosts.push({ name: `Freight`, unitPrice: Number(primaryDoorFrames.specificLogistics.freightCost), currency: pCurrency });
      }
    }

    const internalsCosts = [];
    if (primaryInternals) {
      primaryInternals.currencies?.forEach((c: any) => {
        internalsCosts.push({ componentName: c.componentName, name: `Base Price`, unitPrice: Number(c.basePrice || 0), currency: c.currency || "EUR" });
      });
      primaryInternals.surcharges?.forEach((s: any) => {
        internalsCosts.push({ componentName: 'ALL', name: `Internals - Surcharge: ${s.type}`, unitPrice: Number(s.amount || 0), currency: s.currency || "EUR" });
      });
      if (primaryInternals.specificLogistics?.freightCost) {
        internalsCosts.push({ componentName: 'ALL', name: `Internals - Freight`, unitPrice: Number(primaryInternals.specificLogistics.freightCost), currency: "EUR" });
      }
    }

    // --- TEMPORARY MOCK DATA FOR WILFERSDORF ---
    let finalSteelProvider = primarySteel ? primarySteel.supplierName : "";
    let finalSteelContract = primarySteel ? primarySteel.id : "";
    if (p.projectName.includes("Wilfersdorf")) {
      finalSteelProvider = "NORDEX MOCK SUPPLIER";
      finalSteelContract = "CTR-TEST-2026";
      
      steelCosts.length = 0;
      steelCosts.push({ name: "Base Price", unitPrice: 1250.50, currency: "EUR" });
      steelCosts.push({ name: "Surcharge: Scrap", unitPrice: 150.00, currency: "USD" });
      steelCosts.push({ name: "Surcharge: Alloy", unitPrice: 45.75, currency: "EUR" });
      steelCosts.push({ name: "Freight", unitPrice: 200.00, currency: "EUR" });

      flangesCosts.length = 0;
      flangesCosts.push({ name: "Base Price", unitPrice: 8500.00, currency: "EUR" });
      flangesCosts.push({ name: "Surcharge: Raw Material", unitPrice: 400.00, currency: "USD" });
      flangesCosts.push({ name: "Freight", unitPrice: 1200.00, currency: "EUR" });

      doorFramesCosts.length = 0;
      doorFramesCosts.push({ name: "Base Price", unitPrice: 2100.00, currency: "EUR" });
      doorFramesCosts.push({ name: "Freight", unitPrice: 150.00, currency: "USD" });

      internalsCosts.length = 0;
      internalsCosts.push({ componentName: "Internal Lift", name: "Base Price", unitPrice: 3500.00, currency: "EUR" });
      internalsCosts.push({ componentName: "Service Platforms", name: "Base Price", unitPrice: 1200.00, currency: "EUR" });
      internalsCosts.push({ componentName: "ALL", name: "Global Freight", unitPrice: 800.00, currency: "USD" });
    }
    // -------------------------------------------
    
    return {
      name: p.projectName,
      model: p.towerModel || "SG-145 120m",
      qty: p.qtyTowers || 0,
      steel: p.steelRequiredT || 0,
      flanges: p.flangesRequiredSets || 0,
      steelProvider: finalSteelProvider,
      steelContract: finalSteelContract,
      steelCosts,
      flangesCosts,
      doorFramesCosts,
      internalsCosts,
      towerBOM: p.towerBOM || [],
      logisticsCostLadder: 2500,
      logisticsCostPlatform: 3400,
      logisticsCostLift: 5200,
      complete: true,
    };
  });

  // Unique list of steel providers for the dropdown
  const steelProvidersDB = Array.from(new Set(steelContractsDB.map((c: any) => c.supplierName).filter(Boolean)));

  // State Management
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(dbManufacturers as any);
  const [capabilities, setCapabilities] = useState<Capability[]>(initialCapabilities);
  const [rfqs, setRfqs] = useState<Rfq[]>(initialRfqs);
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);

  // Filters State for RFQ Table
  const [rfqFilter, setRfqFilter] = useState<"all" | "pending" | "answered">("all");
  const [filterId, setFilterId] = useState("");
  const [filterProject, setFilterProject] = useState("");
  const [filterManufacturer, setFilterManufacturer] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterCapable, setFilterCapable] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  // Dialog Sheets State
  const [isCreatingRfq, setIsCreatingRfq] = useState(false);
  const [isRegisteringCap, setIsRegisteringCap] = useState(false);
  const [triggeredAccelerations, setTriggeredAccelerations] = useState<string[]>([]);

  // Create RFQ form state
  const [newRfqProjectName, setNewRfqProjectName] = useState("");
  const [newRfqManufacturers, setNewRfqManufacturers] = useState<string[]>([]);
  const [newRfqProvider, setNewRfqProvider] = useState("");
  const [newRfqContract, setNewRfqContract] = useState("");
  const [newRfqModel, setNewRfqModel] = useState("");
  const [newRfqQty, setNewRfqQty] = useState(0);
  const [newRfqSteel, setNewRfqSteel] = useState(0);
  const [newRfqFlanges, setNewRfqFlanges] = useState(0);
  
  // New RFQ dynamic tables state
  const [newRfqBOM, setNewRfqBOM] = useState<RfqItem[]>([]);
  const [newRfqConversionItems, setNewRfqConversionItems] = useState<RfqConversionItem[]>([]);
  
  // Incomplete alert state
  const [incompleteProjectWarning, setIncompleteProjectWarning] = useState<string | null>(null);
  const [bypassWarning, setBypassWarning] = useState(false);
  const [reminderSent, setReminderSent] = useState(false);


  // Capabilities form state
  const [selectedCapManuId, setSelectedCapManuId] = useState("");
  const [newCapTotalSections, setNewCapTotalSections] = useState(100);
  const [newCapAssignedSections, setNewCapAssignedSections] = useState(0);
  const [newCapModels, setNewCapModels] = useState<string[]>([]);
  const [selectedModelToAdd, setSelectedModelToAdd] = useState("SG-145 120m");

  // Tab switcher from URL change
  const handleTabChange = (value: string) => {
    navigate({ search: { tab: value } });
  };

  // Pre-fill values if project is selected in Create RFQ
  useEffect(() => {
    if (!newRfqProjectName) {
      setIncompleteProjectWarning(null);
      setBypassWarning(false);
      setReminderSent(false);
      return;
    }

    const proj = projectsDB.find(p => p.name === newRfqProjectName);
    if (proj) {
      if (!proj.complete && !bypassWarning) {
        // Collect missing fields
        const missingFields = [];
        if (!proj.steelProvider) missingFields.push(t("conversion.detail.steelProvider"));
        if (!proj.steelContract) missingFields.push(t("conversion.detail.steelContract"));
        if (proj.logisticsCostPlatform === 0) missingFields.push(t("conversion.detail.logisticsCost"));

        setIncompleteProjectWarning(missingFields.join(", "));
      } else {
        setIncompleteProjectWarning(null);
        setNewRfqModel(proj.model);
        setNewRfqQty(proj.qty);
        setNewRfqSteel(proj.steel);
        setNewRfqFlanges(proj.flanges);
        setNewRfqProvider(proj.steelProvider);
        setNewRfqContract(proj.steelContract);

        // Pre-fill BOM table
        const bomItems: RfqItem[] = [];
        let index = 1;

        if (proj.steelCosts && proj.steelCosts.length > 0) {
          proj.steelCosts.forEach(cost => {
            bomItems.push({ id: `b${index++}-${Date.now()}`, name: cost.name, qty: proj.steel, type: "steel", unitPrice: cost.unitPrice, totalPrice: proj.steel * cost.unitPrice, currency: cost.currency });
          });
        } else {
          bomItems.push({ id: `b${index++}-${Date.now()}`, name: `Base Price`, qty: proj.steel, type: "steel", unitPrice: 0, totalPrice: 0, currency: "EUR" });
        }

        if (proj.flangesCosts && proj.flangesCosts.length > 0) {
          proj.flangesCosts.forEach(cost => {
            bomItems.push({ id: `b${index++}-${Date.now()}`, name: cost.name, qty: proj.flanges, type: "flanges", unitPrice: cost.unitPrice, totalPrice: proj.flanges * cost.unitPrice, currency: cost.currency });
          });
        } else {
          bomItems.push({ id: `b${index++}-${Date.now()}`, name: `Base Price`, qty: proj.flanges, type: "flanges", unitPrice: 0, totalPrice: 0, currency: "EUR" });
        }

        if (proj.doorFramesCosts && proj.doorFramesCosts.length > 0) {
          proj.doorFramesCosts.forEach(cost => {
            bomItems.push({ id: `b${index++}-${Date.now()}`, name: cost.name, qty: proj.qty, type: "doorframes", unitPrice: cost.unitPrice, totalPrice: proj.qty * cost.unitPrice, currency: cost.currency });
          });
        } else {
          bomItems.push({ id: `b${index++}-${Date.now()}`, name: `Base Price`, qty: proj.qty, type: "doorframes", unitPrice: 0, totalPrice: 0, currency: "EUR" });
        }

        if (proj.towerBOM && proj.towerBOM.length > 0) {
          for (const item of proj.towerBOM) {
            const totalQty = item.qty * proj.qty;
            const compCosts = proj.internalsCosts?.filter(c => c.componentName === item.name) || [];
            
            if (compCosts.length > 0) {
              compCosts.forEach(cost => {
                bomItems.push({
                  id: `b${index++}-${Date.now()}`, name: `${item.name} - ${cost.name}`, qty: totalQty, type: "internals", unitPrice: cost.unitPrice, totalPrice: totalQty * cost.unitPrice, currency: cost.currency
                });
              });
            } else {
              bomItems.push({
                id: `b${index++}-${Date.now()}`, name: item.name, qty: totalQty, type: "internals", unitPrice: 0, totalPrice: 0, currency: "EUR"
              });
            }
          }
          const genericCosts = proj.internalsCosts?.filter(c => c.componentName === 'ALL') || [];
          genericCosts.forEach(cost => {
             bomItems.push({
               id: `b${index++}-${Date.now()}`, name: cost.name, qty: proj.qty, type: "internals", unitPrice: cost.unitPrice, totalPrice: proj.qty * cost.unitPrice, currency: cost.currency
             });
          });
        } else {
           bomItems.push(
             { id: `b${index++}-${Date.now()}`, name: "Internal Lift", qty: proj.qty, type: "internals", unitPrice: 0, totalPrice: 0, currency: "EUR" },
             { id: `b${index++}-${Date.now()}`, name: "Service Platforms", qty: proj.qty * 3, type: "internals", unitPrice: 0, totalPrice: 0, currency: "EUR" },
             { id: `b${index++}-${Date.now()}`, name: "Aluminum Ladders", qty: proj.qty * 5, type: "internals", unitPrice: 0, totalPrice: 0, currency: "EUR" }
           );
        }
        
        setNewRfqBOM(bomItems);

        // Pre-fill Conversion items table
        setNewRfqConversionItems(BASE_CONVERSION_ITEMS.map((name, i) => ({ 
          id: `c${i}-${Date.now()}`, 
          name 
        })));
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newRfqProjectName, bypassWarning]);

  if (location.pathname !== "/conversion") {
    return <Outlet />;
  }

  // Compute metrics
  const totalRfqsCount = rfqs.length;
  const pendingRfqsCount = rfqs.filter(r => r.status === "Pendiente").length;
  const answeredRfqsCount = rfqs.filter(r => r.status !== "Pendiente").length;

  const totalRfqsPct = 100;
  const pendingPct = totalRfqsCount > 0 ? Math.round((pendingRfqsCount / totalRfqsCount) * 100) : 0;
  const answeredPct = totalRfqsCount > 0 ? Math.round((answeredRfqsCount / totalRfqsCount) * 100) : 0;

  // Breakdown of answered RFQs
  const acceptedCount = rfqs.filter(r => r.status === "Cotizado").length;
  const rejectedCount = rfqs.filter(r => r.status === "Rechazado").length;
  const renegCount = rfqs.filter(r => r.status === "En Re-negociación").length;

  const activeManufacturersCount = manufacturers.filter(m => m.active).length;
  const totalManufacturersCount = manufacturers.length;

  // Calculate Average Coverage
  const totalCoverage = capabilities.reduce((acc, cap) => acc + cap.supportedModels.length, 0);
  const avgCoverage = totalManufacturersCount > 0 ? Math.round((totalCoverage / totalManufacturersCount) * 10) / 10 : 0;

  // Rejection reasons computation
  const rejectByCapacity = rfqs.filter(r => r.rejectionReason === "capacity").length;
  const rejectByCosts = rfqs.filter(r => r.rejectionReason === "costs").length;
  const rejectByLead = rfqs.filter(r => r.rejectionReason === "leadTime").length;

  // Regions representation
  const regionCounts = manufacturers.reduce((acc: Record<string, number>, curr) => {
    acc[curr.region] = (acc[curr.region] || 0) + 1;
    return acc;
  }, {});


  // Handle Capability registration
  const handleRegisterCap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCapManuId) return;

    setCapabilities(capabilities.map(cap => {
      if (cap.manufacturerId === selectedCapManuId) {
        return {
          ...cap,
          totalSections: newCapTotalSections,
          assignedSections: newCapAssignedSections,
          supportedModels: newCapModels
        };
      }
      return cap;
    }));

    // Reset form
    setSelectedCapManuId("");
    setNewCapTotalSections(100);
    setNewCapAssignedSections(0);
    setNewCapModels([]);
    setIsRegisteringCap(false);
  };

  // Add model to editing capabilities
  const handleAddModel = () => {
    if (!selectedModelToAdd || newCapModels.includes(selectedModelToAdd)) return;
    setNewCapModels([...newCapModels, selectedModelToAdd]);
  };

  // Remove model from editing capabilities
  const handleRemoveModel = (model: string) => {
    setNewCapModels(newCapModels.filter(m => m !== model));
  };


  // Handle RFQ creation submission
  const handleCreateRfq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRfqProjectName || newRfqManufacturers.length === 0) return;

    const newCreatedRfqs = newRfqManufacturers.map((manuName, index) => {
      const isProjectMatched = projectsDB.find(p => p.name === newRfqProjectName);
      
      const newId = `RFQ-2024-${String(rfqs.length + 1 + index).padStart(3, "0")}`;
      const newRfq: Rfq = {
        id: newId,
        project: newRfqProjectName,
        manufacturer: manuName,
        status: "Pendiente",
        capable: null,
        date: new Date().toISOString().split("T")[0],
        model: newRfqModel,
        qty: newRfqQty,
        steel: newRfqSteel,
        flanges: newRfqFlanges,
        steelProvider: newRfqProvider,
        steelContract: newRfqContract,
        logisticsCostLadder: isProjectMatched?.logisticsCostLadder || 2000,
        logisticsCostPlatform: isProjectMatched?.logisticsCostPlatform || 3000,
        logisticsCostLift: isProjectMatched?.logisticsCostLift || 5000,
        consolidatedBOM: [...newRfqBOM],
        conversionItems: [...newRfqConversionItems],
      };
      return newRfq;
    });

    setRfqs([...newCreatedRfqs, ...rfqs]);

    // Reset form states
    setNewRfqProjectName("");
    setNewRfqManufacturers([]);
    setNewRfqProvider("");
    setNewRfqContract("");
    setNewRfqModel("");
    setNewRfqQty(0);
    setNewRfqSteel(0);
    setNewRfqFlanges(0);
    setNewRfqBOM([]);
    setNewRfqConversionItems([]);
    setBypassWarning(false);
    setIncompleteProjectWarning(null);
    setReminderSent(false);
    setIsCreatingRfq(false);
  };

  // Active steel contracts based on selected provider
  const filteredContracts = steelContractsDB.filter(
    c => c.status === "active" && (newRfqProvider ? c.supplierName === newRfqProvider : true)
  );

  // Filters calculation
  const filteredRfqs = rfqs.filter((rfq) => {
    // 1. Interactive KPI Filters
    if (rfqFilter === "pending" && rfq.status !== "Pendiente") return false;
    if (rfqFilter === "answered" && rfq.status === "Pendiente") return false;

    // 2. Column Level Filters
    if (filterId && !rfq.id.toLowerCase().includes(filterId.toLowerCase())) return false;
    if (filterProject && !rfq.project.toLowerCase().includes(filterProject.toLowerCase())) return false;
    if (filterManufacturer && !rfq.manufacturer.toLowerCase().includes(filterManufacturer.toLowerCase())) return false;
    const displayDate = rfq.date.includes("-") ? rfq.date.split('-').reverse().join('/') : rfq.date;
    if (filterDate && !displayDate.includes(filterDate)) return false;

    if (filterCapable !== "all") {
      if (filterCapable === "yes" && rfq.capable !== true) return false;
      if (filterCapable === "no" && rfq.capable !== false) return false;
      if (filterCapable === "pending" && rfq.capable !== null) return false;
    }

    if (filterStatus !== "all" && rfq.status !== filterStatus) return false;

    return true;
  });

  // Load capability editing form
  const openCapEditSheet = (manuId: string) => {
    const cap = capabilities.find(c => c.manufacturerId === manuId);
    setSelectedCapManuId(manuId);
    if (cap) {
      setNewCapTotalSections(cap.totalSections);
      setNewCapAssignedSections(cap.assignedSections);
      setNewCapModels(cap.supportedModels);
    } else {
      setNewCapTotalSections(100);
      setNewCapAssignedSections(0);
      setNewCapModels([]);
    }
    setIsRegisteringCap(true);
  };

  return (
    <PageShell title={t("conversion.title")} subtitle={t("conversion.subtitle")}>
      <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
        {/* TAB 1: DASHBOARD PANEL */}
        <TabsContent value="dashboard" className="space-y-6">
          {/* Localized labels for new widgets */}
          {(() => {
            const labels = {
              es: {
                timelineTitle: "Línea de Tiempo de Plazos Mínimos",
                timelineSub: "Plazo de fabricación crítico de 32 semanas (Regla de Oro NORDEX)",
                onTime: "En Tiempo",
                delayed: "Demorado / Crítico",
                remaining: "semanas restantes",
                actionAcc: "Aceleración Fast-Track",
                actionAccSent: "¡Aceleración Iniciada!",
                workloadTitle: "Cola de Trabajo Pendiente por Torrero",
                workloadSub: "Balanceo de carga y proyectos asignados en sourcing",
                pendingProjects: "Proyectos en espera",
                mapTitle: "Distribución Geográfica de Proyectos",
                mapSub: "Seguimiento satelital de parques eólicos activos",
                weeksLimit: "Límite 32 sem",
                kpiWeeks: "Plazos (Regla 32 Sem)",
                kpiWeeksSub: "Margen mínimo de fabricación",
                underLimit: "Bajo límite mínimo",
                okLimit: "Suficiente",
                projectCount: "Proyectos",
                triggeredToast: "¡Alerta de aceleración Fast-Track transmitida con éxito a compras y logística!"
              },
              en: {
                timelineTitle: "Minimum Lead Time Timeline",
                timelineSub: "32-week critical manufacturing lead time (NORDEX Golden Rule)",
                onTime: "On Time",
                delayed: "Delayed / Critical",
                remaining: "weeks remaining",
                actionAcc: "Fast-Track Acceleration",
                actionAccSent: "Acceleration Started!",
                workloadTitle: "Pending Workload per Manufacturer",
                workloadSub: "Load balancing and assigned projects in sourcing",
                pendingProjects: "Pending projects",
                mapTitle: "Geographical Project Distribution",
                mapSub: "Satellite tracking of active wind farms",
                weeksLimit: "32-week Limit",
                kpiWeeks: "Plazos (32-Week Rule)",
                kpiWeeksSub: "Minimum manufacturing weeks",
                underLimit: "Under minimum limit",
                okLimit: "Sufficient",
                projectCount: "Projects",
                triggeredToast: "Fast-Track acceleration alert successfully transmitted to procurement and logistics!"
              }
            }[lang === "es" || lang === "en" ? lang : "es"];

            // Projects with 32-week limit calculation — with real lat/lng for Leaflet
            const projectsTimeData: MapProject[] = [
              { name: "Parque Eólico Vientos del Sur", weeks: 38, location: "Patagonia, Argentina", lat: -51.0, lng: -69.5, sections: 45, model: "SG-145 120m", steelProvider: "ArcelorMittal" },
              { name: "Ampliación Norte", weeks: 26, location: "Zaragoza, España", lat: 41.65, lng: -0.88, sections: 24, model: "V150 110m", steelProvider: "NLMK" },
              { name: "Renovación Costa Este", weeks: 15, location: "Texas, EE.UU.", lat: 31.5, lng: -99.0, sections: 36, model: "GE-137 90m", steelProvider: "ThyssenKrupp" }
            ];

            const onTimeProjects = projectsTimeData.filter(p => p.weeks >= 32).length;
            const delayedProjects = projectsTimeData.filter(p => p.weeks < 32).length;

            const handleTriggerAcceleration = (projName: string) => {
              if (triggeredAccelerations.includes(projName)) return;
              setTriggeredAccelerations([...triggeredAccelerations, projName]);
            };

            return (
              <div className="space-y-6">
                {/* Notification toast if any fast track acceleration is active */}
                {triggeredAccelerations.length > 0 && (
                  <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs rounded-xl flex items-center justify-between animate-fadeIn">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>{labels.triggeredToast} ({triggeredAccelerations.join(", ")})</span>
                    </div>
                    <Button 
                      variant="ghost" 
                      onClick={() => setTriggeredAccelerations([])} 
                      className="h-6 px-2 text-[10px] text-emerald-400 hover:bg-emerald-500/10 rounded"
                    >
                      Cerrar
                    </Button>
                  </div>
                )}

                {/* KPI grid */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {t("conversion.totalRequested")}
                      </CardTitle>
                      <FileText className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-foreground">{totalRfqsCount}</div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        100% {t("conversion.pctOfTotal")}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {t("conversion.dash.kpi.rfqRate")}
                      </CardTitle>
                      <Activity className="h-4 w-4 text-emerald-400" />
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="text-2xl font-bold text-foreground">{answeredPct}%</div>
                      <Progress value={answeredPct} className="h-1 bg-white/10" />
                      <p className="text-[11px] text-muted-foreground">
                        {answeredRfqsCount} / {totalRfqsCount} {t("conversion.answered").toLowerCase()}
                      </p>
                    </CardContent>
                  </Card>

                  {/* 32-Week Golden Rule KPI Semáforo */}
                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {labels.kpiWeeks}
                      </CardTitle>
                      <Clock className="h-4 w-4 text-yellow-500" />
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-red-400">{delayedProjects}</span>
                        <span className="text-xs text-muted-foreground">/ {projectsTimeData.length}</span>
                        <span className="text-[11px] ml-auto text-red-400 bg-red-400/10 px-2 py-0.5 rounded-full font-medium">
                          {labels.delayed.split(" / ")[0]}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {labels.kpiWeeksSub} (32 sem)
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {t("conversion.dash.kpi.activeManu")}
                      </CardTitle>
                      <Factory className="h-4 w-4 text-blue-400" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-foreground">
                        {activeManufacturersCount} <span className="text-sm font-normal text-muted-foreground">/ {totalManufacturersCount}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {t("conversion.dash.kpi.activeManuSub")}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                {/* Sourcing Timeline Monitor & Workload Queue grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Timeline 32-Week Sourcing Window */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        {labels.timelineTitle}
                      </CardTitle>
                      <CardDescription>{labels.timelineSub}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="relative pt-4">
                        {/* 32-week cutline visual overlay */}
                        <div className="absolute top-0 bottom-0 left-[64%] border-l-2 border-dashed border-red-500/40 z-10 flex flex-col justify-start">
                          <span className="text-[9px] font-bold text-red-400 bg-zinc-950 px-1 py-0.5 rounded -translate-x-1/2 border border-red-500/20 -mt-2">
                            {labels.weeksLimit}
                          </span>
                        </div>

                        <div className="space-y-4">
                          {projectsTimeData.map(proj => {
                            const isDelayed = proj.weeks < 32;
                            // Calculate percentage: standard max is 50 weeks for rendering
                            const pctValue = Math.min((proj.weeks / 50) * 100, 100);

                            return (
                              <div key={proj.name} className="space-y-1.5 relative">
                                <div className="flex justify-between items-center text-xs">
                                  <span className="font-semibold text-foreground">{proj.name}</span>
                                  <div className="flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                      isDelayed ? "bg-red-500/10 text-red-400" : "bg-emerald-500/10 text-emerald-400"
                                    }`}>
                                      {proj.weeks} {labels.remaining}
                                    </span>
                                  </div>
                                </div>
                                
                                <div className="flex items-center gap-3">
                                  <div className="flex-1 h-3.5 bg-white/5 border border-white/5 rounded-full overflow-hidden relative">
                                    <div 
                                      className={`h-full rounded-full transition-all duration-500 ${
                                        isDelayed 
                                          ? "bg-gradient-to-r from-red-600 to-red-400" 
                                          : "bg-gradient-to-r from-emerald-600 to-emerald-400"
                                      }`}
                                      style={{ width: `${pctValue}%` }}
                                    />
                                  </div>

                                  {isDelayed && (
                                    <Button
                                      size="sm"
                                      variant={triggeredAccelerations.includes(proj.name) ? "secondary" : "destructive"}
                                      onClick={() => handleTriggerAcceleration(proj.name)}
                                      disabled={triggeredAccelerations.includes(proj.name)}
                                      className="h-7 text-[10px] font-semibold px-3 rounded-md transition-all duration-200"
                                    >
                                      {triggeredAccelerations.includes(proj.name) ? (
                                        <span className="flex items-center gap-1">
                                          <CheckCircle2 className="h-3 w-3" />
                                          {labels.actionAccSent}
                                        </span>
                                      ) : (
                                        labels.actionAcc
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Workload Balancer: Queue per supplier */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-blue-400" />
                        {labels.workloadTitle}
                      </CardTitle>
                      <CardDescription>{labels.workloadSub}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {manufacturers.filter(m => m.active).map(manu => {
                        const pendingCount = rfqs.filter(r => r.manufacturer === manu.name && r.status === "Pendiente").length;
                        const totalCountForManu = rfqs.filter(r => r.manufacturer === manu.name).length;
                        // Calculate bar percentage
                        const barPct = totalCountForManu > 0 ? (pendingCount / totalCountForManu) * 100 : 0;

                        return (
                          <div key={manu.id} className="space-y-2">
                            <div className="flex justify-between items-center text-xs">
                              <div className="flex flex-col">
                                <span className="font-semibold text-foreground">{manu.name}</span>
                                <span className="text-[10px] text-muted-foreground">{manu.country} ({manu.region})</span>
                              </div>
                              <div className="text-right">
                                <span className="font-bold text-foreground">{pendingCount}</span>
                                <span className="text-muted-foreground"> {labels.pendingProjects.toLowerCase()}</span>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="h-2 bg-white/5 border border-white/5 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    pendingCount > 1 
                                      ? "bg-amber-500" 
                                      : pendingCount === 1 
                                      ? "bg-sky-500" 
                                      : "bg-emerald-500"
                                  }`}
                                  style={{ width: `${barPct || (pendingCount > 0 ? 30 : 0)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                </div>

                {/* Satellite Project Distribution Map & Actions grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Geographical map card — Leaflet interactive */}
                  <Card className="lg:col-span-2 bg-white/5 border-white/10 overflow-hidden">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <Globe className="h-4 w-4 text-blue-400" />
                        {labels.mapTitle}
                      </CardTitle>
                      <CardDescription className="flex items-center gap-3">
                        <span>{labels.mapSub}</span>
                        <span className="flex items-center gap-1.5 ml-auto text-[10px]">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                          <span className="text-emerald-400">En tiempo</span>
                          <span className="w-2 h-2 rounded-full bg-red-500 inline-block ml-2"></span>
                          <span className="text-red-400">Demorado</span>
                        </span>
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 overflow-hidden rounded-b-xl">
                      <Suspense fallback={
                        <div className="h-[420px] flex items-center justify-center bg-zinc-950 text-muted-foreground text-xs gap-2">
                          <Globe className="h-4 w-4 animate-spin text-blue-400" />
                          Cargando mapa interactivo...
                        </div>
                      }>
                        <ProjectMap projects={projectsTimeData} height="420px" />
                      </Suspense>
                    </CardContent>
                  </Card>

                  {/* Quick Actions (Dashboard sidebar widget) */}
                  <Card className="bg-white/5 border-white/10 flex flex-col justify-between">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        {t("conversion.dash.actions.title")}
                      </CardTitle>
                      <CardDescription>Accesos directos rápidos de control</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-1 flex flex-col justify-center">
                      <Button 
                        onClick={() => setIsCreatingRfq(true)}
                        className="w-full flex items-center justify-between h-11 bg-primary hover:bg-primary/90 text-white rounded-lg transition duration-200"
                      >
                        <span className="font-medium text-[13.5px]">{t("conversion.dash.actions.createRfq")}</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline"
                        onClick={() => handleTabChange("manufacturers")}
                        className="w-full flex items-center justify-between h-11 border-white/10 hover:bg-white/5 text-foreground rounded-lg transition duration-200"
                      >
                        <span className="font-medium text-[13.5px]">{t("conversion.dash.actions.registerSupplier")}</span>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                {/* Secondary row: Rejection reasons & geographical headquarters */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Rejection reasons progress bars */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground">{t("conversion.dash.kpi.rejectedBreakdown")}</CardTitle>
                      <CardDescription>
                        {t("conversion.rfqLog.sub")}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex justify-between text-[13px] text-muted-foreground">
                          <span>{t("conversion.reason.capacity")}</span>
                          <span className="font-semibold text-foreground">{rejectByCapacity} RFQs</span>
                        </div>
                        <Progress value={rejectedCount > 0 ? (rejectByCapacity / rejectedCount) * 100 : 0} className="h-2 bg-white/10" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between text-[13px] text-muted-foreground">
                          <span>{t("conversion.reason.costs")}</span>
                          <span className="font-semibold text-foreground">{rejectByCosts} RFQs</span>
                        </div>
                        <Progress value={rejectedCount > 0 ? (rejectByCosts / rejectedCount) * 100 : 0} className="h-2 bg-white/10" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between text-[13px] text-muted-foreground">
                          <span>{t("conversion.reason.leadTime")}</span>
                          <span className="font-semibold text-foreground">{rejectByLead} RFQs</span>
                        </div>
                        <Progress value={rejectedCount > 0 ? (rejectByLead / rejectedCount) * 100 : 0} className="h-2 bg-white/10" />
                      </div>
                    </CardContent>
                  </Card>

                  {/* Regional geodistribution grid */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold flex items-center gap-2 text-foreground">
                        <Globe className="h-5 w-5 text-blue-400" />
                        {t("conversion.dash.kpi.geoDist")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        {["Europa", "América", "Asia", "África", "Oceanía"].map((reg) => {
                          const count = regionCounts[reg] || 0;
                          return (
                            <div key={reg} className="p-3 rounded-xl bg-white/5 border border-white/5 text-center space-y-1">
                              <div className="text-[11px] text-muted-foreground">{reg}</div>
                              <div className="text-lg font-bold text-foreground">{count}</div>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            );
          })()}
        </TabsContent>

        {/* TAB 2: RFQS MANAGER & LOG */}
        <TabsContent value="rfqs" className="space-y-6">
          {/* Top Interactive Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card 
              onClick={() => setRfqFilter("all")}
              className={`cursor-pointer transition duration-300 bg-white/5 border-white/10 hover:bg-white/10 ${
                rfqFilter === "all" ? "ring-2 ring-primary border-transparent" : ""
              }`}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[13px] font-medium text-muted-foreground">
                  {t("conversion.totalRequested")}
                </CardTitle>
                <ClipboardList className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{totalRfqsCount}</div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {totalRfqsPct}% {t("conversion.pctOfTotal").toLowerCase()}
                </div>
              </CardContent>
            </Card>

            <Card 
              onClick={() => setRfqFilter("pending")}
              className={`cursor-pointer transition duration-300 bg-white/5 border-white/10 hover:bg-white/10 ${
                rfqFilter === "pending" ? "ring-2 ring-yellow-500 border-transparent" : ""
              }`}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[13px] font-medium text-muted-foreground">
                  {t("conversion.pending")}
                </CardTitle>
                <Clock className="h-4 w-4 text-yellow-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{pendingRfqsCount}</div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {pendingPct}% {t("conversion.pctOfTotal").toLowerCase()}
                </div>
              </CardContent>
            </Card>

            <Card 
              onClick={() => setRfqFilter("answered")}
              className={`cursor-pointer transition duration-300 bg-white/5 border-white/10 hover:bg-white/10 ${
                rfqFilter === "answered" ? "ring-2 ring-emerald-500 border-transparent" : ""
              }`}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[13px] font-medium text-muted-foreground">
                  {t("conversion.answered")}
                </CardTitle>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="text-2xl font-bold text-foreground">{answeredRfqsCount}</div>
                <div className="text-[11px] text-muted-foreground flex justify-between">
                  <span>{answeredPct}% {t("conversion.pctOfTotal").toLowerCase()}</span>
                  <div className="flex gap-2 text-[10px] font-medium">
                    <span className="text-emerald-400">{acceptedCount} Ac.</span>
                    <span className="text-red-400">{rejectedCount} Rej.</span>
                    <span className="text-blue-400">{renegCount} Ren.</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Log Card */}
          <Card className="bg-white/5 border-white/10">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[16px] text-foreground">{t("conversion.rfqLog")}</CardTitle>
                <CardDescription>{t("conversion.rfqLog.sub")}</CardDescription>
              </div>
              <Button 
                onClick={() => setIsCreatingRfq(true)}
                className="bg-primary hover:bg-primary/95 text-white flex items-center gap-2 h-9 px-4 rounded-lg font-medium text-[13px] transition duration-200"
              >
                <Plus className="h-4 w-4" />
                {t("conversion.create.btn")}
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/10 hover:bg-transparent">
                    {/* ID COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.id")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterId ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              placeholder={t("conversion.search.id")}
                              value={filterId}
                              onChange={(e) => setFilterId(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white placeholder-white/30 focus-visible:ring-primary"
                            />
                            {filterId && (
                              <Button onClick={() => setFilterId("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* PROJECT COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.project")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterProject ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              placeholder={t("conversion.search.project")}
                              value={filterProject}
                              onChange={(e) => setFilterProject(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white placeholder-white/30 focus-visible:ring-primary"
                            />
                            {filterProject && (
                              <Button onClick={() => setFilterProject("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* MANUFACTURER COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.manufacturer")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterManufacturer ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              placeholder={t("conversion.search.manufacturer")}
                              value={filterManufacturer}
                              onChange={(e) => setFilterManufacturer(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white placeholder-white/30 focus-visible:ring-primary"
                            />
                            {filterManufacturer && (
                              <Button onClick={() => setFilterManufacturer("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* DATE COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.date")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterDate ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              type="text"
                              placeholder="DD/MM/YYYY"
                              value={filterDate}
                              onChange={(e) => setFilterDate(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white focus-visible:ring-primary"
                            />
                            {filterDate && (
                              <Button onClick={() => setFilterDate("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* CAPABLE COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.capable")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterCapable !== "all" ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-2 bg-zinc-900 border-white/10" align="start">
                            <select 
                              value={filterCapable}
                              onChange={(e) => setFilterCapable(e.target.value)}
                              className="w-full h-8 text-xs bg-zinc-800 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
                            >
                              <option value="all">{t("conversion.opt.all")}</option>
                              <option value="yes">{t("conversion.opt.yes")}</option>
                              <option value="no">{t("conversion.opt.no")}</option>
                              <option value="pending">{t("conversion.opt.pending")}</option>
                            </select>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* STATUS COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.status")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterStatus !== "all" ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-2 bg-zinc-900 border-white/10" align="start">
                            <select 
                              value={filterStatus}
                              onChange={(e) => setFilterStatus(e.target.value)}
                              className="w-full h-8 text-xs bg-zinc-800 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
                            >
                              <option value="all">{t("conversion.opt.all")}</option>
                              <option value="Cotizado">Cotizado</option>
                              <option value="Pendiente">Pendiente</option>
                              <option value="Rechazado">Rechazado</option>
                              <option value="En Re-negociación">En Re-negociación</option>
                            </select>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRfqs.map((rfq) => {
                    // Compute days past since sent date
                    const days = Math.max(0, Math.floor((new Date().getTime() - new Date(rfq.date).getTime()) / (1000 * 3600 * 24)));
                    
                    return (
                      <TableRow 
                        key={rfq.id}
                        onClick={() => setSelectedRfq(rfq)}
                        className="cursor-pointer border-b border-white/5 hover:bg-white/5"
                      >
                        <TableCell className="font-medium text-foreground">{rfq.id}</TableCell>
                        <TableCell className="text-foreground">{rfq.project}</TableCell>
                        <TableCell className="text-foreground">{rfq.manufacturer}</TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-[13px] text-white/80">{rfq.date.includes("-") ? rfq.date.split('-').reverse().join('/') : rfq.date}</span>
                            <span className={`text-[10px] font-medium mt-0.5 ${rfq.status === "Pendiente" ? "text-yellow-500" : "text-muted-foreground"}`}>
                              {rfq.status === "Pendiente" 
                                ? `${t("conversion.days.waiting")} ${days} ${t("conversion.days")}`
                                : `${t("conversion.days.sent")} ${days} ${t("conversion.days")}`
                              }
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {rfq.capable === true && (
                            <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                              {t("conversion.detail.confirmed")}
                            </Badge>
                          )}
                          {rfq.capable === false && (
                            <Badge className="bg-red-500/10 text-red-400 border-red-500/20">
                              {t("conversion.detail.rejected")}
                            </Badge>
                          )}
                          {rfq.capable === null && (
                            <Badge className="bg-yellow-500/10 text-yellow-400 border-yellow-500/20">
                              {t("conversion.detail.tbc")}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {rfq.status === "Cotizado" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Cotizado
                            </span>
                          )}
                          {rfq.status === "Pendiente" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-yellow-500 font-medium">
                              <Clock className="h-3.5 w-3.5" /> Pendiente
                            </span>
                          )}
                          {rfq.status === "En Re-negociación" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-blue-400 font-medium">
                              <Activity className="h-3.5 w-3.5" /> En Re-negociación
                            </span>
                          )}
                          {rfq.status === "Rechazado" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-red-400 font-medium">
                              <XCircle className="h-3.5 w-3.5" /> 
                              Rechazado - {rfq.rejectionReason ? t(`conversion.reason.${rfq.rejectionReason}` as any) : ""}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: MANUFACTURERS LIST */}
        <TabsContent value="manufacturers" className="space-y-6">
          <ConversionManufacturersTab manufacturers={manufacturers} setManufacturers={setManufacturers} />
        </TabsContent>

        {/* TAB 4: TECHNICAL CAPABILITIES */}
        <TabsContent value="capabilities" className="space-y-6">
          <Card className="bg-white/5 border-white/10">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[16px] text-foreground">{t("conversion.cap.title")}</CardTitle>
                <CardDescription>{t("conversion.cap.sub")}</CardDescription>
              </div>
              <Button 
                onClick={() => setIsRegisteringCap(true)}
                className="bg-primary hover:bg-primary/95 text-white flex items-center gap-2 h-9 px-4 rounded-lg font-medium text-[13px] transition duration-200"
              >
                <Plus className="h-4 w-4" />
                Registrar Limitaciones
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/10 hover:bg-transparent">
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.cap.col.manu")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">Capacidad Remanente (%)</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">Secciones (Asignadas / Totales)</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.cap.col.models")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {capabilities.map((cap) => {
                    const manufacturer = manufacturers.find(m => m.id === cap.manufacturerId);
                    if (!manufacturer) return null;

                    const remanentCount = cap.totalSections - cap.assignedSections;
                    const remanentPct = cap.totalSections > 0 ? Math.max(0, Math.round((remanentCount / cap.totalSections) * 100)) : 0;

                    return (
                      <TableRow key={cap.manufacturerId} className="border-b border-white/5 hover:bg-white/5">
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">{manufacturer.name}</span>
                            <span className="text-[10px] text-muted-foreground">{manufacturer.region} • {manufacturer.country}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3 w-48">
                            <Progress value={remanentPct} className="h-2 flex-1 bg-white/10" />
                            <span className="text-[12px] font-bold text-foreground">{remanentPct}%</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-foreground font-medium">{cap.assignedSections}</span>
                          <span className="text-muted-foreground text-xs"> / {cap.totalSections} secciones</span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {cap.supportedModels.length > 0 ? (
                              cap.supportedModels.map((model) => (
                                <Badge key={model} variant="outline" className="bg-primary/5 border-primary/20 text-foreground text-[10px] py-0.5 px-2">
                                  {model}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-muted-foreground text-xs">{t("conversion.cap.noCap")}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => openCapEditSheet(cap.manufacturerId)}
                            className="h-8 text-primary hover:bg-muted/50 font-medium text-xs px-2.5 rounded-lg"
                          >
                            Modificar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG SHEET 1: RFQ DETAIL */}
      <Sheet open={!!selectedRfq} onOpenChange={(open) => !open && setSelectedRfq(null)}>
        {selectedRfq && (
          <SheetContent className="sm:max-w-xl w-[90vw] overflow-y-auto bg-background border-border text-foreground">
            <SheetHeader className="mb-6 border-b border-border pb-4">
              <SheetTitle className="text-foreground text-lg flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                {t("conversion.detail.title")}
              </SheetTitle>
              <SheetDescription className="text-muted-foreground">
                {t("conversion.detail.sub")} - <strong>{selectedRfq.id}</strong>
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-6">
              {/* Executive Info Box */}
              <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-muted/50 border border-border/50">
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.col.project")}</span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.project}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.col.manufacturer")}</span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.manufacturer}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.detail.sent")}</span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.date}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.detail.currentStatus")}</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {selectedRfq.status === "Cotizado" && <span className="text-emerald-400 font-semibold text-sm">Cotizado</span>}
                    {selectedRfq.status === "Pendiente" && <span className="text-yellow-500 font-semibold text-sm">Pendiente</span>}
                    {selectedRfq.status === "En Re-negociación" && <span className="text-blue-400 font-semibold text-sm">En Re-negociación</span>}
                    {selectedRfq.status === "Rechazado" && (
                      <span className="text-red-400 font-semibold text-sm">
                        Rechazado - {selectedRfq.rejectionReason ? t(`conversion.reason.${selectedRfq.rejectionReason}` as any) : ""}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Status Alert for Rejections */}
              {selectedRfq.status === "Rechazado" && (
                <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/20 flex gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-red-300">Motivo del Rechazo</div>
                    <p className="text-xs text-red-200/80">
                      El fabricante ha rechazado participar en esta cotización argumentando: <strong>{selectedRfq.rejectionReason ? t(`conversion.reason.${selectedRfq.rejectionReason}` as any) : ""}</strong>.
                    </p>
                  </div>
                </div>
              )}

              {/* Dynamic BOM Table */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-border/50 pb-2 text-foreground">
                  Materiales a Suministrar (BOM)
                </h3>
                <div className="border border-border rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="text-xs font-semibold text-muted-foreground">Componente</TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground">Cantidad / Unidades</TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right">Precio Unit. (€)</TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right">Precio Total (€)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {["steel", "flanges", "doorframes", "internals", "extra"].map(category => {
                        const items = selectedRfq.consolidatedBOM?.filter((i: any) => i.type === category);
                        if (!items || items.length === 0) return null;
                        
                        const titleMap: Record<string, string> = {
                          "steel": "Acero",
                          "flanges": "Bridas",
                          "doorframes": "Marcos de Puerta",
                          "internals": "Componentes Internos",
                          "extra": "Ítems Adicionales"
                        };

                        return (
                          <Fragment key={category}>
                            <TableRow className="bg-muted/30">
                              <TableCell colSpan={4} className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider">{titleMap[category]}</TableCell>
                            </TableRow>
                            {items.map((item: any) => (
                              <TableRow key={item.id} className="hover:bg-transparent border-b border-border/50">
                                <TableCell className="text-xs font-medium text-foreground">{item.name}</TableCell>
                                <TableCell className="text-xs text-muted-foreground">{item.qty}</TableCell>
                                <TableCell className="text-xs text-muted-foreground text-right">{item.unitPrice ? `${getCurrencySymbol(item.currency || 'EUR')} ${item.unitPrice.toLocaleString()}` : "-"}</TableCell>
                                <TableCell className="text-xs font-medium text-foreground text-right">{item.totalPrice ? `${getCurrencySymbol(item.currency || 'EUR')} ${item.totalPrice.toLocaleString()}` : "-"}</TableCell>
                              </TableRow>
                            ))}
                          </Fragment>
                        );
                      })}
                      {!selectedRfq.consolidatedBOM?.length && (
                        <TableRow className="hover:bg-transparent border-b border-border/50">
                          <TableCell colSpan={4} className="text-xs text-muted-foreground text-center">BOM antiguo (sin detalles dinámicos)</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Supply Chain Details */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-border/50 pb-2 text-foreground">
                  {t("conversion.detail.supplyChain")}
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.steelProvider")}</span>
                    <select 
                      defaultValue={selectedRfq.steelProvider || "ArcelorMittal"}
                      className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
                    >
                      {steelProvidersDB.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.steelContract")}</span>
                    <select 
                      defaultValue={selectedRfq.steelContract || "CTR-2024-899-AM"}
                      className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
                    >
                      {/* Active contracts filtered by the selected provider */}
                      {steelContractsDB.filter(c => c.status === "active" && (selectedRfq.steelProvider ? c.supplierName === selectedRfq.steelProvider : true)).map(c => (
                        <option key={c.id} value={c.id}>{c.id}</option>
                      ))}
                      <option value="SPOT">SPOT</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Dynamic Conversion Breakdown */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-border/50 pb-2 text-foreground">
                  Desglose de Cotización de Conversión
                </h3>
                <div className="border border-border rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="text-xs font-semibold text-muted-foreground">Concepto a Cotizar por el Torrero</TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right">Cotización</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedRfq.conversionItems?.length ? (() => {
                        const groups: Record<string, any[]> = {};
                        selectedRfq.conversionItems.forEach((item: any) => {
                          const parts = item.name.split(": ");
                          const category = parts.length > 1 ? parts[0] : "Otros";
                          const cleanName = parts.length > 1 ? parts.slice(1).join(": ") : item.name;
                          if (!groups[category]) groups[category] = [];
                          groups[category].push({ ...item, cleanName });
                        });

                        return Object.entries(groups).map(([category, items]) => (
                          <Fragment key={category}>
                            <TableRow className="bg-muted/30">
                              <TableCell colSpan={2} className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider">{category}</TableCell>
                            </TableRow>
                            {items.map(item => (
                              <TableRow key={item.id} className="hover:bg-transparent border-b border-border/50">
                                <TableCell className="text-xs font-medium text-foreground">{item.cleanName}</TableCell>
                                <TableCell className="text-right">
                                  <Input 
                                    type="number"
                                    disabled={selectedRfq.status === "Cotizado" || selectedRfq.status === "Rechazado"}
                                    placeholder={selectedRfq.status === "Pendiente" ? "Esperando proveedor..." : "Costo"}
                                    className="h-7 w-32 text-xs text-right border-border bg-muted/50 text-foreground ml-auto"
                                  />
                                </TableCell>
                              </TableRow>
                            ))}
                          </Fragment>
                        ));
                      })() : (
                        <TableRow className="hover:bg-transparent border-b border-border/50">
                          <TableCell colSpan={2} className="text-xs text-muted-foreground text-center">Desglose antiguo (sin detalles dinámicos)</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>

            <SheetFooter className="mt-8 border-t border-border pt-4 flex gap-2">
              <Button 
                variant="outline" 
                onClick={() => setSelectedRfq(null)}
                className="border-border hover:bg-muted/50 text-foreground text-xs h-9 px-4 rounded-lg"
              >
                {t("conversion.detail.close")}
              </Button>
              {selectedRfq.status === "Pendiente" && (
                <Button 
                  onClick={() => {
                    setRfqs(rfqs.map(r => r.id === selectedRfq.id ? { ...r, status: "Cotizado", capable: true } : r));
                    setSelectedRfq(null);
                  }}
                  className="bg-primary hover:bg-primary/90 text-foreground text-xs h-9 px-4 rounded-lg"
                >
                  {t("conversion.detail.register")}
                </Button>
              )}
            </SheetFooter>
          </SheetContent>
        )}
      </Sheet>

      {/* DIALOG SHEET 3: CREATE NEW RFQ */}
      <Sheet open={isCreatingRfq} onOpenChange={setIsCreatingRfq}>
        <SheetContent className="sm:max-w-3xl w-[90vw] overflow-y-auto bg-background border-border text-foreground">
          <SheetHeader className="mb-6 border-b border-border pb-4">
            <SheetTitle className="text-foreground">{t("conversion.create.title")}</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              Crea una solicitud de cotización (RFQ) y envíala a múltiples fabricantes activos.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreateRfq} className="space-y-6">
            {/* 1. PROJECT DROPDOWN SELECT */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.col.project")}</label>
              <select 
                required
                value={newRfqProjectName}
                onChange={(e) => setNewRfqProjectName(e.target.value)}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Proyecto --</option>
                {projectsDB.map(p => (
                  <option key={p.name} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>

            {/* Incomplete warning panel */}
            {incompleteProjectWarning && (
              <div className="p-4 rounded-xl bg-yellow-950/20 border border-yellow-500/20 space-y-3">
                <div className="flex gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-500 shrink-0" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-yellow-400">¡Atención! Este proyecto está incompleto</div>
                    <p className="text-xs text-yellow-200/80">
                      Falta definir la siguiente información técnica o de costes: <strong>{incompleteProjectWarning}</strong>. No es posible pre-cargarla.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button 
                    type="button"
                    size="sm"
                    onClick={() => setReminderSent(true)}
                    disabled={reminderSent}
                    className={`text-xs h-8 px-3 rounded-lg flex items-center gap-1.5 ${
                      reminderSent 
                        ? "bg-muted border border-zinc-700 text-zinc-500" 
                        : "bg-yellow-600 hover:bg-yellow-500 text-foreground"
                    }`}
                  >
                    <Send className="h-3 w-3" />
                    {reminderSent ? "¡Recordatorio Enviado!" : "Enviar Recordatorio al Dept."}
                  </Button>
                  <Button 
                    type="button" 
                    size="sm" 
                    variant="ghost"
                    onClick={() => setBypassWarning(true)}
                    className="text-xs h-8 px-3 hover:bg-muted/50 text-yellow-300 font-semibold"
                  >
                    {t("conversion.create.proceedBtn")}
                  </Button>
                </div>
              </div>
            )}

            {/* 2. MULTI-SELECT MANUFACTURERS (TORREROS) */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.col.manufacturer")}s (Solo activos)</label>
              <div className="p-3 bg-muted/50 border border-border rounded-xl space-y-2 max-h-36 overflow-y-auto">
                {manufacturers.filter(m => m.active).map(m => (
                  <label key={m.id} className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                    <input 
                      type="checkbox"
                      checked={newRfqManufacturers.includes(m.name)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setNewRfqManufacturers([...newRfqManufacturers, m.name]);
                        } else {
                          setNewRfqManufacturers(newRfqManufacturers.filter(name => name !== m.name));
                        }
                      }}
                      className="rounded border-border bg-muted text-primary focus:ring-primary"
                    />
                    <span>{m.name} <span className="text-[10px] text-muted-foreground">({m.region})</span></span>
                  </label>
                ))}
              </div>
            </div>

            {/* 3. STEEL PROVIDER SELECT */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.detail.steelProvider")}</label>
              <select 
                required
                value={newRfqProvider}
                onChange={(e) => {
                  setNewRfqProvider(e.target.value);
                  setNewRfqContract(""); // reset contract
                }}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Proveedor --</option>
                {steelProvidersDB.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            {/* 4. STEEL CONTRACT SELECT */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.detail.steelContract")} (Solo activos de este proveedor)</label>
              <select 
                required
                value={newRfqContract}
                onChange={(e) => setNewRfqContract(e.target.value)}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Contrato --</option>
                {filteredContracts.map(c => (
                  <option key={c.id} value={c.id}>{c.id}</option>
                ))}
                <option value="SPOT">SPOT</option>
              </select>
            </div>

            {/* 5. DYNAMIC PRE-LOADED/EDITABLE DETAILS */}
            <div className="space-y-6 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Materiales a Suministrar (BOM)</h4>
                <Button 
                  type="button" 
                  size="sm" 
                  variant="outline" 
                  onClick={() => setNewRfqBOM([...newRfqBOM, { id: `extra-${Date.now()}`, name: "", qty: 1, type: "extra", unitPrice: 0, totalPrice: 0 }])}
                  className="h-7 text-xs border-border hover:bg-muted/50 text-primary"
                >
                  <Plus className="h-3 w-3 mr-1" /> Ítem Adicional
                </Button>
              </div>
              <div className="border border-border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-b border-border hover:bg-transparent">
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground min-w-[250px]">Componente</TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-24">Cant.</TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-32 text-right">Precio Unit. (€)</TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-32 text-right">Total (€)</TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {newRfqBOM.length === 0 && (
                      <TableRow className="border-b border-border/50 hover:bg-transparent">
                        <TableCell colSpan={5} className="text-center text-xs text-muted-foreground h-12">Selecciona un proyecto para precargar el BOM</TableCell>
                      </TableRow>
                    )}
                    
                    {["steel", "flanges", "doorframes", "internals", "extra"].map(category => {
                      const items = newRfqBOM.filter((i: any) => i.type === category);
                      if (items.length === 0) return null;
                      
                      const titleMap: Record<string, string> = {
                        "steel": "Acero",
                        "flanges": "Bridas",
                        "doorframes": "Marcos de Puerta",
                        "internals": "Componentes Internos",
                        "extra": "Ítems Adicionales"
                      };

                      return (
                        <Fragment key={category}>
                          <TableRow className="bg-muted/30">
                            <TableCell colSpan={5} className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider">{titleMap[category]}</TableCell>
                          </TableRow>
                          {items.map((item: any) => {
                            const idx = newRfqBOM.findIndex(i => i.id === item.id);
                            return (
                              <TableRow key={item.id} className="border-b border-border/50 hover:bg-transparent">
                                <TableCell className="p-2">
                                    <Input 
                                      title={item.name}
                                      value={item.name}
                                      onChange={(e) => {
                                        const newBom = [...newRfqBOM];
                                        newBom[idx].name = e.target.value;
                                        setNewRfqBOM(newBom);
                                      }}
                                      placeholder="Nombre del componente"
                                      className="h-8 text-xs border-border bg-muted/50 text-foreground w-full"
                                    />
                                </TableCell>
                                <TableCell className="p-2">
                                  <Input 
                                    type="number"
                                    value={item.qty || ""}
                                    onChange={(e) => {
                                      const newBom = [...newRfqBOM];
                                      const newQty = Number(e.target.value);
                                      newBom[idx].qty = newQty;
                                      newBom[idx].totalPrice = newQty * Number(newBom[idx].unitPrice || 0);
                                      setNewRfqBOM(newBom);
                                    }}
                                    className="h-8 text-xs border-border bg-muted/50 text-foreground text-center"
                                  />
                                </TableCell>
                                <TableCell className="p-2">
                                  <div className="relative flex items-center">
                                    <span className="absolute left-3 text-xs text-muted-foreground">{getCurrencySymbol(item.currency || 'EUR')}</span>
                                    <Input 
                                      type="number"
                                      value={item.unitPrice || ""}
                                      onChange={(e) => {
                                        const newBom = [...newRfqBOM];
                                        const price = Number(e.target.value);
                                        newBom[idx].unitPrice = price;
                                        newBom[idx].totalPrice = price * Number(newBom[idx].qty || 0);
                                        setNewRfqBOM(newBom);
                                      }}
                                      placeholder="0.00"
                                      className="h-8 text-xs border-border bg-muted/50 text-foreground w-full text-right pl-6"
                                    />
                                  </div>
                                </TableCell>
                                <TableCell className="p-2 text-right align-middle text-xs font-semibold text-foreground">
                                  {item.totalPrice ? `${getCurrencySymbol(item.currency || 'EUR')} ${item.totalPrice.toLocaleString()}` : `${getCurrencySymbol(item.currency || 'EUR')} 0`}
                                </TableCell>
                                <TableCell className="p-2 text-center">
                                  <Button 
                                    variant="ghost" 
                                    size="icon" 
                                    onClick={() => setNewRfqBOM(newRfqBOM.filter(i => i.id !== item.id))}
                                    className="h-6 w-6 text-red-400 hover:bg-red-400/10 rounded"
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-border/50">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Desglose de Cotización de Conversión</h4>
                <Button 
                  type="button" 
                  size="sm" 
                  variant="outline" 
                  onClick={() => setNewRfqConversionItems([...newRfqConversionItems, { id: `c-extra-${Date.now()}`, name: "" }])}
                  className="h-7 text-xs border-border hover:bg-muted/50 text-primary"
                >
                  <Plus className="h-3 w-3 mr-1" /> Ítem Adicional
                </Button>
              </div>
              <div className="border border-border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-b border-border hover:bg-transparent">
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground">Concepto a Cotizar por el Torrero</TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-32 text-right">Cotización (€)</TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {newRfqConversionItems.length === 0 && (
                      <TableRow className="border-b border-border/50 hover:bg-transparent">
                        <TableCell colSpan={3} className="text-center text-xs text-muted-foreground h-12">Selecciona un proyecto para cargar el desglose</TableCell>
                      </TableRow>
                    )}
                    
                    {(() => {
                      const groups: Record<string, { idx: number, item: any, cleanName: string }[]> = {};
                      newRfqConversionItems.forEach((item, idx) => {
                        const parts = item.name.split(": ");
                        const category = parts.length > 1 ? parts[0] : "Otros";
                        const cleanName = parts.length > 1 ? parts.slice(1).join(": ") : item.name;
                        if (!groups[category]) groups[category] = [];
                        groups[category].push({ idx, item, cleanName });
                      });

                      return Object.entries(groups).map(([category, items]) => (
                        <Fragment key={category}>
                          <TableRow className="bg-muted/30">
                            <TableCell colSpan={3} className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider">{category}</TableCell>
                          </TableRow>
                          {items.map(({ idx, item, cleanName }) => (
                            <TableRow key={item.id} className="border-b border-border/50 hover:bg-transparent">
                              <TableCell className="p-2">
                                <Input 
                                  value={cleanName}
                                  onChange={(e) => {
                                    const newItems = [...newRfqConversionItems];
                                    const newVal = e.target.value;
                                    newItems[idx].name = category !== "Otros" ? `${category}: ${newVal}` : newVal;
                                    setNewRfqConversionItems(newItems);
                                  }}
                                  placeholder="Concepto a cotizar"
                                  className="h-8 text-xs border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-muted/50 text-foreground"
                                />
                              </TableCell>
                              <TableCell className="p-2 text-right">
                                <Input 
                                  disabled
                                  placeholder="A cotizar"
                                  className="h-8 text-xs text-right border-border bg-muted/20 text-muted-foreground/70"
                                />
                              </TableCell>
                              <TableCell className="p-2 text-center">
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  onClick={() => setNewRfqConversionItems(newRfqConversionItems.filter(i => i.id !== item.id))}
                                  className="h-6 w-6 text-red-400 hover:bg-red-400/10 rounded"
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </Fragment>
                      ));
                    })()}
                  </TableBody>
                </Table>
              </div>
            </div>

            <SheetFooter className="mt-8 pt-4 border-t border-border">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsCreatingRfq(false)}
                className="border-border hover:bg-muted/50 text-foreground"
              >
                Volver
              </Button>
              <Button 
                type="submit"
                className="bg-primary hover:bg-primary/90 text-foreground"
              >
                {t("conversion.create.submitBtn")}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* DIALOG SHEET 4: REGISTRATION FORM FOR TECHNICAL CAPABILITIES */}
      <Sheet open={isRegisteringCap} onOpenChange={setIsRegisteringCap}>
        <SheetContent className="sm:max-w-md bg-background border-border text-foreground">
          <SheetHeader className="mb-6">
            <SheetTitle className="text-foreground">Registrar Limitaciones Técnicas</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              Configura los límites de capacidad en tramos y los modelos homologados para el fabricante.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleRegisterCap} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.cap.col.manu")}</label>
              <select 
                required
                value={selectedCapManuId}
                onChange={(e) => {
                  setSelectedCapManuId(e.target.value);
                  const cap = capabilities.find(c => c.manufacturerId === e.target.value);
                  if (cap) {
                    setNewCapTotalSections(cap.totalSections);
                    setNewCapAssignedSections(cap.assignedSections);
                    setNewCapModels(cap.supportedModels);
                  }
                }}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Fabricante --</option>
                {manufacturers.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Capacidad Total (Secciones de Torre)</label>
              <Input 
                type="number"
                required
                value={newCapTotalSections}
                onChange={(e) => setNewCapTotalSections(Number(e.target.value))}
                className="h-9 border-white/10 text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Secciones Asignadas Actualmente</label>
              <Input 
                type="number"
                required
                value={newCapAssignedSections}
                onChange={(e) => setNewCapAssignedSections(Number(e.target.value))}
                className="h-9 border-white/10 text-white"
              />
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Modelos de Torre Homologados</label>
              <div className="flex gap-2">
                <select
                  value={selectedModelToAdd}
                  onChange={(e) => setSelectedModelToAdd(e.target.value)}
                  className="flex-1 h-9 bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary text-xs"
                >
                  <option value="SG-145 120m">SG-145 120m</option>
                  <option value="V150 110m">V150 110m</option>
                  <option value="GE-137 90m">GE-137 90m</option>
                  <option value="N163 125m">N163 125m</option>
                </select>
                <Button 
                  type="button"
                  onClick={handleAddModel}
                  className="bg-primary hover:bg-primary/90 text-white h-9 px-3 text-xs font-semibold rounded-lg"
                >
                  Añadir
                </Button>
              </div>

              {/* List of currently homolated models in form */}
              <div className="flex flex-wrap gap-1 mt-2">
                {newCapModels.map((model) => (
                  <Badge key={model} className="bg-primary/20 text-primary-tint border border-primary/20 flex items-center gap-1.5 text-[11px] py-1 px-2.5 rounded-lg">
                    {model}
                    <button 
                      type="button"
                      onClick={() => handleRemoveModel(model)}
                      className="text-red-400 hover:text-red-300 font-bold ml-1.5 focus:outline-none"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            <SheetFooter className="mt-8 pt-4 border-t border-white/10">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsRegisteringCap(false)}
                className="border-white/10 hover:bg-white/5 text-white"
              >
                Volver
              </Button>
              <Button 
                type="submit"
                className="bg-primary hover:bg-primary/90 text-white"
              >
                Guardar Limitaciones
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}
