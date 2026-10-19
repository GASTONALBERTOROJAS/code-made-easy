import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { useState, useEffect, lazy, Suspense, Fragment, useMemo } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConversionHistoryTab } from "@/components/conversion/history-tab";
import { getConversionManufacturers } from "@/functions/conversion-manufacturers";
import { getConversionProjects } from "@/functions/conversion-projects";
import { getSteelContracts } from "@/functions/steel-contracts";
import { getFlangesContracts } from "@/functions/flanges-contracts";
import { getInternalsContracts } from "@/functions/internals-contracts";
import {
  getConversionRfqs,
  createConversionRfq,
  submitRfqPortalQuote,
  updateRfqStatus,
  deleteConversionRfq,
  generateRfqToken,
  getRfqAuditLogs,
} from "@/functions/conversion-rfqs";
import { ConversionManufacturersTab } from "@/components/conversion/manufacturers-tab";
import { useI18n } from "@/lib/i18n";
import {
  CheckCircle2,
  XCircle,
  FileText,
  Factory,
  Wrench,
  ClipboardList,
  Clock,
  Filter,
  BarChart3,
  TrendingUp,
  Globe,
  Activity,
  ShieldAlert,
  Euro,
  Target,
  Award,
  ArrowUpRight,
  Plus,
  AlertTriangle,
  Send,
  Mail,
  Lock,
  Unlock,
  Trash2,
  Pencil,
  Search,
  ChevronDown,
  ChevronRight,
  Layers,
  CircleDot,
  DoorClosed,
  Boxes,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
  Label,
} from "recharts";

import type { MapProject } from "@/components/project-map";

// Lazy load ProjectMap to avoid SSR Leaflet window errors
const ProjectMap = lazy(() =>
  import("@/components/project-map").then((m) => ({ default: m.ProjectMap })),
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

export interface InternalsAllocation {
  id: string;
  supplierName: string;
  contractId: string;
  packageCategory?: string;
  assignedQty?: number;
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
  assignedContractId?: string;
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
  steel?: number; // Net weight (NX)
  grossSteel?: number; // Gross weight (input by TM)
  scrapRate?: number; // Scrap % calculated from gross vs net
  flanges?: number;
  flangeCurrency?: string;
  flangeExchangeRate?: number;
  steelProvider?: string;
  steelContract?: string;
  flangesProvider?: string;
  flangesContract?: string;
  doorFramesProvider?: string;
  doorFramesContract?: string;
  internalsProvider?: string;
  internalsContract?: string;
  internalsContracts?: InternalsAllocation[];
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
  towers?: { model: string; count: number; components?: any[] }[];
  steel: number;
  flanges: number;
  steelProvider: string;
  steelContract: string;
  flangesProvider: string;
  flangesContract: string;
  doorFramesProvider: string;
  doorFramesContract: string;
  internalsProvider: string;
  internalsContract: string;
  internalsAllocations?: InternalsAllocation[];
  steelCosts?: { name: string; unitPrice: number; currency?: string }[];
  flangesCosts?: { name: string; unitPrice: number; currency?: string }[];
  doorFramesCosts?: { name: string; unitPrice: number; currency?: string }[];
  internalsCosts?: { componentName: string; name: string; unitPrice: number; currency?: string }[];
  towerBOM?: any[];
  logisticsCostLadder: number;
  logisticsCostPlatform: number;
  logisticsCostLift: number;
  complete: boolean;
}

const getCurrencySymbol = (cur: string) => {
  if (cur === "USD") return "$";
  if (cur === "EUR") return "€";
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
  "Logistics: Factory to Wind Farm Freight",
  "Overhead: Financial Costs",
  "Overhead: Mark-up & Profit",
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
    const [dbManufacturers, allProjects, steelContractsDB, dbRfqs, allFlangesContracts, internalsContractsDB] = await Promise.all([
      getConversionManufacturers().catch(() => []),
      getConversionProjects().catch(() => []),
      getSteelContracts().catch(() => []),
      getConversionRfqs().catch(() => []),
      getFlangesContracts().catch(() => []),
      getInternalsContracts().catch(() => []),
    ]);
    const flangesContractsDB = (allFlangesContracts || []).filter((c: any) => c.componentType !== "door_frames" && c.componentType !== "doorframes");
    const doorFramesContractsDB = (allFlangesContracts || []).filter((c: any) => c.componentType === "door_frames" || c.componentType === "doorframes");
    return { dbManufacturers, allProjects, steelContractsDB, dbRfqs, flangesContractsDB, doorFramesContractsDB, internalsContractsDB };
  },
  component: ConversionPage,
});

function ConversionPage() {
  const location = useLocation();
  const search = Route.useSearch() as any;
  const tab = search?.tab || "dashboard";
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  const { dbManufacturers, allProjects, steelContractsDB, dbRfqs, flangesContractsDB, doorFramesContractsDB, internalsContractsDB } = Route.useLoaderData();

  const getPackageNameForContract = (
    contractId?: string,
    contractDetails?: any,
    supplierName?: string,
    idx: number = 0
  ): string => {
    const details = contractDetails || internalsContractsDB.find((c: any) => c.id === contractId);
    const categories: string[] = [];
    if (details?.currencies?.length > 0) {
      details.currencies.forEach((cur: any) => {
        if (cur.componentCategory && !categories.includes(cur.componentCategory)) {
          categories.push(cur.componentCategory);
        }
      });
    }
    const compNames: string[] = [];
    if (details?.currencies?.length > 0) {
      details.currencies.forEach((cur: any) => {
        if (cur.componentName && !compNames.includes(cur.componentName)) {
          compNames.push(cur.componentName);
        }
      });
    }
    const combined = [
      ...categories,
      ...compNames,
      details?.contractName || "",
      contractId || "",
      supplierName || "",
    ]
      .join(" ")
      .toLowerCase();

    if (
      combined.includes("cable") ||
      combined.includes("lynxeo") ||
      combined.includes("prysmian") ||
      combined.includes("far east")
    ) {
      return "Cables & Electrical";
    }
    if (combined.includes("lift") || combined.includes("elevator") || combined.includes("avanti")) {
      return "Lift & Elevator System";
    }
    if (combined.includes("ladder") || combined.includes("fall arrest") || combined.includes("hailo")) {
      return "Ladders & Fall Arrest";
    }
    if (combined.includes("platform") || combined.includes("deck") || combined.includes("service")) {
      return "Service Platforms";
    }
    if (combined.includes("busbar")) {
      return "Busbars & Power";
    }
    if (categories.length > 0) {
      return categories.slice(0, 2).join(" & ");
    }
    return idx === 0 ? "Tower Internals Package" : `Internals Package #${idx + 1}`;
  };

  const projectsDB: Project[] = (allProjects || []).map((p: any) => {
    const primarySteel = p.steelAssignments?.[0]?.contractDetails;
    const primaryFlanges = p.flangesAssignments?.[0]?.contractDetails;
    const primaryDoorFrames = p.doorFramesAssignments?.[0]?.contractDetails;
    const primaryInternals = p.internalsAssignments?.[0]?.contractDetails;

    const steelCosts = [];
    if (primarySteel) {
      const pCurrency = primarySteel.currencies?.[0]?.currency || "EUR";
      steelCosts.push({
        name: `Base Price`,
        unitPrice: Number(primarySteel.currencies?.[0]?.basePrice || 0),
        currency: pCurrency,
      });
      primarySteel.surcharges?.forEach((s: any) => {
        steelCosts.push({
          name: `Surcharge: ${s.type}`,
          unitPrice: Number(s.amount || 0),
          currency: s.currency || pCurrency,
        });
      });
      if (primarySteel.specificLogistics?.freightCost) {
        steelCosts.push({
          name: `Freight`,
          unitPrice: Number(primarySteel.specificLogistics.freightCost),
          currency: pCurrency,
        });
      }
    }

    const flangesCosts = [];
    const doorFramesCosts: any[] = [];
    if (primaryFlanges) {
      const pCurrency = primaryFlanges.currencies?.[0]?.currency || "EUR";
      flangesCosts.push({
        name: `Base Price`,
        unitPrice: Number(primaryFlanges.currencies?.[0]?.basePrice || 0),
        currency: pCurrency,
      });
      primaryFlanges.surcharges?.forEach((s: any) => {
        flangesCosts.push({
          name: `Surcharge: ${s.type}`,
          unitPrice: Number(s.amount || 0),
          currency: s.currency || pCurrency,
        });
      });
      if (primaryFlanges.specificLogistics?.freightCost) {
        flangesCosts.push({
          name: `Freight`,
          unitPrice: Number(primaryFlanges.specificLogistics.freightCost),
          currency: pCurrency,
        });
      }
    }

    if (primaryDoorFrames) {
      const pCurrency = primaryDoorFrames.currencies?.[0]?.currency || "EUR";
      doorFramesCosts.push({
        name: `Base Price`,
        unitPrice: Number(primaryDoorFrames.currencies?.[0]?.basePrice || 0),
        currency: pCurrency,
      });
      primaryDoorFrames.surcharges?.forEach((s: any) => {
        doorFramesCosts.push({
          name: `Surcharge: ${s.type}`,
          unitPrice: Number(s.amount || 0),
          currency: s.currency || pCurrency,
        });
      });
      if (primaryDoorFrames.specificLogistics?.freightCost) {
        doorFramesCosts.push({
          name: `Freight`,
          unitPrice: Number(primaryDoorFrames.specificLogistics.freightCost),
          currency: pCurrency,
        });
      }
    }

    const internalsCosts = [];
    if (primaryInternals) {
      primaryInternals.currencies?.forEach((c: any) => {
        internalsCosts.push({
          componentName: c.componentName,
          name: `Base Price`,
          unitPrice: Number(c.basePrice || 0),
          currency: c.currency || "EUR",
        });
      });
      primaryInternals.surcharges?.forEach((s: any) => {
        internalsCosts.push({
          componentName: "ALL",
          name: `Internals - Surcharge: ${s.type}`,
          unitPrice: Number(s.amount || 0),
          currency: s.currency || "EUR",
        });
      });
      if (primaryInternals.specificLogistics?.freightCost) {
        internalsCosts.push({
          componentName: "ALL",
          name: `Internals - Freight`,
          unitPrice: Number(primaryInternals.specificLogistics.freightCost),
          currency: "EUR",
        });
      }
    }

    // --- TEMPORARY MOCK DATA FOR WILFERSDORF ---
    let finalSteelProvider = primarySteel ? primarySteel.supplierName : (p.steelAssignments?.[0]?.supplierName || (steelContractsDB[0]?.supplierName || "ArcelorMittal"));
    let finalSteelContract = primarySteel ? primarySteel.id : (p.steelAssignments?.[0]?.contractId || (steelContractsDB[0]?.id || "CTR-2024-899-AM"));

    let finalFlangesProvider = primaryFlanges ? primaryFlanges.supplierName : (p.flangesAssignments?.[0]?.supplierName || (flangesContractsDB[0]?.supplierName || "Iraeta Energy Equipment Co., Ltd"));
    let finalFlangesContract = primaryFlanges ? primaryFlanges.id : (p.flangesAssignments?.[0]?.contractId || (flangesContractsDB[0]?.id || "e399fcb5-4f54-4509-9560-840d97618b9f"));

    let finalDoorFramesProvider = primaryDoorFrames ? primaryDoorFrames.supplierName : (p.doorFramesAssignments?.[0]?.supplierName || (doorFramesContractsDB[0]?.supplierName || "Mock Door Frames Supplier"));
    let finalDoorFramesContract = primaryDoorFrames ? primaryDoorFrames.id : (p.doorFramesAssignments?.[0]?.contractId || (doorFramesContractsDB[0]?.id || "b1e042ab-585e-490f-b7e4-86c2fbd59b86"));

    let finalInternalsProvider = primaryInternals ? primaryInternals.supplierName : (p.internalsAssignments?.[0]?.supplierName || (internalsContractsDB[0]?.supplierName || "Lynxeo"));
    let finalInternalsContract = primaryInternals ? primaryInternals.id : (p.internalsAssignments?.[0]?.contractId || (internalsContractsDB[0]?.id || "CTR-2027-LYNXEO-01"));

    let internalsAllocations: InternalsAllocation[] = [];
    if (p.internalsAssignments && p.internalsAssignments.length > 0) {
      internalsAllocations = p.internalsAssignments.map((a: any, idx: number) => {
        const supp = a.contractDetails?.supplierName || a.supplierName || finalInternalsProvider;
        const ctrId = a.contractId || (a.contractDetails?.id || finalInternalsContract);
        return {
          id: a.id || `alloc-${idx}-${Date.now()}`,
          supplierName: supp,
          contractId: ctrId,
          packageCategory: a.contractDetails?.componentCategory || a.category || getPackageNameForContract(ctrId, a.contractDetails, supp, idx),
          assignedQty: a.assignedQty || 0,
        };
      });
    } else {
      internalsAllocations = [
        {
          id: `alloc-0-${Date.now()}`,
          supplierName: finalInternalsProvider,
          contractId: finalInternalsContract,
          packageCategory: getPackageNameForContract(finalInternalsContract, primaryInternals, finalInternalsProvider, 0),
        },
      ];
    }

    if (p.projectName.includes("Wilfersdorf")) {
      finalSteelProvider = "NORDEX MOCK SUPPLIER";
      finalSteelContract = "CTR-TEST-2026";
      finalFlangesProvider = "Iraeta Energy Equipment Co., Ltd";
      finalFlangesContract = "e399fcb5-4f54-4509-9560-840d97618b9f";
      finalDoorFramesProvider = "Mock Door Frames Supplier";
      finalDoorFramesContract = "b1e042ab-585e-490f-b7e4-86c2fbd59b86";
      finalInternalsProvider = "Lynxeo";
      finalInternalsContract = "CTR-2027-LYNXEO-01";
      internalsAllocations = [
        {
          id: "w-int-1",
          supplierName: "Lynxeo",
          contractId: "CTR-2027-LYNXEO-01",
          packageCategory: "LV-Cables & Busbars",
        },
        {
          id: "w-int-2",
          supplierName: "Avanti Wind Systems",
          contractId: "CTR-2026-AVANTI-02",
          packageCategory: "Internal Lift / Elevators",
        },
        {
          id: "w-int-3",
          supplierName: "Hailo Wind Systems",
          contractId: "CTR-2026-HAILO-01",
          packageCategory: "Ladders & Platforms",
        },
      ];

      steelCosts.length = 0;
      steelCosts.push({ name: "Base Price", unitPrice: 1250.5, currency: "EUR" });
      steelCosts.push({ name: "Surcharge: Scrap", unitPrice: 150.0, currency: "USD" });
      steelCosts.push({ name: "Surcharge: Alloy", unitPrice: 45.75, currency: "EUR" });
      steelCosts.push({ name: "Freight", unitPrice: 200.0, currency: "EUR" });

      flangesCosts.length = 0;
      flangesCosts.push({ name: "Base Price", unitPrice: 8500.0, currency: "EUR" });
      flangesCosts.push({ name: "Surcharge: Raw Material", unitPrice: 400.0, currency: "USD" });
      flangesCosts.push({ name: "Freight", unitPrice: 1200.0, currency: "EUR" });

      doorFramesCosts.length = 0;
      doorFramesCosts.push({ name: "Base Price", unitPrice: 2100.0, currency: "EUR" });
      doorFramesCosts.push({ name: "Freight", unitPrice: 150.0, currency: "USD" });

      internalsCosts.length = 0;
      internalsCosts.push({
        componentName: "Internal Lift",
        name: "Base Price",
        unitPrice: 3500.0,
        currency: "EUR",
      });
      internalsCosts.push({
        componentName: "Service Platforms",
        name: "Base Price",
        unitPrice: 1200.0,
        currency: "EUR",
      });
      internalsCosts.push({
        componentName: "ALL",
        name: "Global Freight",
        unitPrice: 800.0,
        currency: "USD",
      });
    }
    // -------------------------------------------

    return {
      name: p.projectName,
      model: p.towerModel || "SG-145 120m",
      qty: p.qtyTowers || 0,
      towers: p.towers && p.towers.length > 0 ? p.towers : [{ model: p.towerModel || "Generic", count: p.qtyTowers || 1, components: p.towerBOM || [] }],
      steel: p.steelRequiredT || 0,
      flanges: p.flangesRequiredSets || 0,
      steelProvider: finalSteelProvider,
      steelContract: finalSteelContract,
      flangesProvider: finalFlangesProvider,
      flangesContract: finalFlangesContract,
      doorFramesProvider: finalDoorFramesProvider,
      doorFramesContract: finalDoorFramesContract,
      internalsProvider: finalInternalsProvider,
      internalsContract: finalInternalsContract,
      internalsAllocations,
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

  // Unique lists of component providers for dropdowns
  const steelProvidersDB = Array.from(
    new Set(steelContractsDB.map((c: any) => c.supplierName).filter(Boolean)),
  );
  const flangesProvidersDB = Array.from(
    new Set(flangesContractsDB.map((c: any) => c.supplierName).filter(Boolean)),
  );
  const doorFramesProvidersDB = Array.from(
    new Set(doorFramesContractsDB.map((c: any) => c.supplierName).filter(Boolean)),
  );
  const internalsProvidersDB = Array.from(
    new Set(internalsContractsDB.map((c: any) => c.supplierName).filter(Boolean)),
  );

  // State Management
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(dbManufacturers as any);
  const [capabilities, setCapabilities] = useState<Capability[]>(initialCapabilities);
  const [rfqs, setRfqs] = useState<Rfq[]>((dbRfqs as any) || []);
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);

  // Portal Simulator State
  const [isSimulatingPortal, setIsSimulatingPortal] = useState(false);
  const [portalInputs, setPortalInputs] = useState<Record<string, number>>({});
  const [portalGrossSteel, setPortalGrossSteel] = useState<number>(0);
  const [portalFlangeCurrency, setPortalFlangeCurrency] = useState<string>("EUR");
  const [portalFlangeFxRate, setPortalFlangeFxRate] = useState<number>(1.0);

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  useEffect(() => {
    if (selectedRfq) {
      getRfqAuditLogs({ data: { rfqId: selectedRfq.id } }).then(setAuditLogs);
    } else {
      setAuditLogs([]);
    }
  }, [selectedRfq]);

  // Email Dispatch State
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSupplier, setEmailSupplier] = useState("");
  const [emailDeadline, setEmailDeadline] = useState("14");
  const [isEmailing, setIsEmailing] = useState(false);

  // Comparison State
  const [isComparingRfqs, setIsComparingRfqs] = useState(false);
  const [compareSelectedProject, setCompareSelectedProject] = useState("");

  // Split Award Dialog State
  const [splitAwardDialogOpen, setSplitAwardDialogOpen] = useState(false);
  const [splitAwardTarget, setSplitAwardTarget] = useState<{
    rfqId: string;
    projectRfqs: Rfq[];
    maxQty: number;
    projName: string;
    manuName: string;
  } | null>(null);
  const [splitAwardQty, setSplitAwardQty] = useState<number>(0);
  const [mockRfqs, setMockRfqs] = useState<Rfq[] | null>(null);

  // Edit RFQ State
  const [editRfqOpen, setEditRfqOpen] = useState(false);
  const [editRfqData, setEditRfqData] = useState<{
    id: string;
    project: string;
    originalStatus: string;
    status: string;
    originalQty: number;
    qty: number;
    justification?: string;
    wasAwarded: boolean;
  } | null>(null);
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});

  const STATE_WEIGHT: Record<string, number> = {
    Borrador: 0,
    Pendiente: 1,
    "En Revisión": 2,
    Cotizado: 3,
    Adjudicado: 4,
    "No Asignado": -1,
    Rechazado: -1,
  };

  // Initialize mock capabilities to simulate Master Schedule technical limitations
  useEffect(() => {
    if (capabilities.length === 0 && manufacturers.length > 0) {
      const allProjectModels = Array.from(new Set((allProjects || []).map((p: any) => p.towerModel || p.model).filter(Boolean)));
      const mocks = manufacturers.map((m: any, idx: number) => ({
        manufacturerId: m.id,
        totalSections: 100 + idx * 20,
        assignedSections: idx * 15,
        // Support project models so fabricators can be selected for RFQs
        supportedModels: idx % 3 !== 2
          ? Array.from(new Set([...allProjectModels, "SG-145 120m", "V150 110m"]))
          : ["GE-137 90m"],
      }));
      setCapabilities(mocks);
    }
  }, [manufacturers, capabilities.length, allProjects]);

  // Filters State for RFQ Table
  const [rfqFilter, setRfqFilter] = useState<"all" | "pending" | "answered">("all");
  const [filterId, setFilterId] = useState("");
  const [filterProject, setFilterProject] = useState("");
  const [filterManufacturer, setFilterManufacturer] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterCapable, setFilterCapable] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  // Dialog Sheets State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{ open: boolean, title: string, desc: string, onConfirm: () => void }>({ open: false, title: "", desc: "", onConfirm: () => {} });
  const [isCreatingRfq, setIsCreatingRfq] = useState(false);
  const [isRegisteringCap, setIsRegisteringCap] = useState(false);
  const [triggeredAccelerations, setTriggeredAccelerations] = useState<string[]>([]);

  // Create RFQ form state
  const [newRfqProjectName, setNewRfqProjectName] = useState("");
  const [newRfqManufacturers, setNewRfqManufacturers] = useState<string[]>([]);
  const [newRfqProvider, setNewRfqProvider] = useState("");
  const [newRfqContract, setNewRfqContract] = useState("");
  const [isSteelLocked, setIsSteelLocked] = useState(true);
  const [newRfqFlangesProvider, setNewRfqFlangesProvider] = useState("");
  const [newRfqFlangesContract, setNewRfqFlangesContract] = useState("");
  const [isFlangesLocked, setIsFlangesLocked] = useState(true);
  const [newRfqDoorFramesProvider, setNewRfqDoorFramesProvider] = useState("");
  const [newRfqDoorFramesContract, setNewRfqDoorFramesContract] = useState("");
  const [isDoorFramesLocked, setIsDoorFramesLocked] = useState(true);
  const [newRfqInternalsProvider, setNewRfqInternalsProvider] = useState("");
  const [newRfqInternalsContract, setNewRfqInternalsContract] = useState("");
  const [newRfqInternalsAllocations, setNewRfqInternalsAllocations] = useState<InternalsAllocation[]>([]);
  const [isInternalsLocked, setIsInternalsLocked] = useState(true);
  const [newRfqModel, setNewRfqModel] = useState("");
  const [newRfqQty, setNewRfqQty] = useState(0);
  const [newRfqSteel, setNewRfqSteel] = useState(0);
  const [newRfqFlanges, setNewRfqFlanges] = useState(0);

  // New RFQ dynamic tables state
  const [newRfqBOM, setNewRfqBOM] = useState<RfqItem[]>([]);
  const [newRfqConversionItems, setNewRfqConversionItems] = useState<RfqConversionItem[]>([]);
  const [rfqModalTab, setRfqModalTab] = useState<"scope" | "bom">("scope");
  const totalBomSum = useMemo(() => {
    return newRfqBOM.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
  }, [newRfqBOM]);

  const updateInternalsAlloc = (id: string, field: keyof InternalsAllocation, value: any) => {
    setNewRfqInternalsAllocations((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const removeInternalsAlloc = (id: string) => {
    setNewRfqInternalsAllocations((prev) => prev.filter((item) => item.id !== id));
  };

  const addInternalsAlloc = () => {
    const defaultSupplier = internalsProvidersDB[0] || "Lynxeo";
    const matchedContracts = internalsContractsDB.filter((c: any) => c.supplierName === defaultSupplier);
    const defaultContract = matchedContracts[0]?.id || "SPOT";
    const autoPkg = getPackageNameForContract(
      defaultContract,
      matchedContracts[0],
      defaultSupplier,
      newRfqInternalsAllocations.length,
    );
    setNewRfqInternalsAllocations((prev) => [
      ...prev,
      {
        id: `int-${Date.now()}`,
        supplierName: defaultSupplier,
        contractId: defaultContract,
        packageCategory: autoPkg,
      },
    ]);
  };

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

  // RFQ Creation Project and Models helpers
  const selectedProject = useMemo(() => {
    return projectsDB.find((p) => p.name === newRfqProjectName) || null;
  }, [projectsDB, newRfqProjectName]);

  const availableModelsForProject = useMemo(() => {
    if (!selectedProject) return [];
    if (selectedProject.towers && selectedProject.towers.length > 0) {
      return selectedProject.towers;
    }
    return [{ model: selectedProject.model || "Generic", count: selectedProject.qty || 1, components: selectedProject.towerBOM || [] }];
  }, [selectedProject]);

  const currentModelMaxQty = useMemo(() => {
    const match = availableModelsForProject.find((m) => m.model === newRfqModel);
    return match ? match.count : (selectedProject?.qty || 1);
  }, [availableModelsForProject, newRfqModel, selectedProject]);

  const buildRfqBomItems = (proj: Project, qty: number, steel: number, flanges: number, selectedModelName?: string): RfqItem[] => {
    const bomItems: RfqItem[] = [];
    let index = 1;

    if (proj.steelCosts && proj.steelCosts.length > 0) {
      proj.steelCosts.forEach((cost) => {
        bomItems.push({
          id: `b${index++}-${Date.now()}`,
          name: cost.name,
          qty: steel,
          type: "steel",
          unitPrice: cost.unitPrice,
          totalPrice: steel * cost.unitPrice,
          currency: cost.currency,
        });
      });
    } else {
      bomItems.push({
        id: `b${index++}-${Date.now()}`,
        name: `Base Price`,
        qty: steel,
        type: "steel",
        unitPrice: 0,
        totalPrice: 0,
        currency: "EUR",
      });
    }

    if (proj.flangesCosts && proj.flangesCosts.length > 0) {
      proj.flangesCosts.forEach((cost) => {
        bomItems.push({
          id: `b${index++}-${Date.now()}`,
          name: cost.name,
          qty: flanges,
          type: "flanges",
          unitPrice: cost.unitPrice,
          totalPrice: flanges * cost.unitPrice,
          currency: cost.currency,
        });
      });
    } else {
      bomItems.push({
        id: `b${index++}-${Date.now()}`,
        name: `Base Price`,
        qty: flanges,
        type: "flanges",
        unitPrice: 0,
        totalPrice: 0,
        currency: "EUR",
      });
    }

    if (proj.doorFramesCosts && proj.doorFramesCosts.length > 0) {
      proj.doorFramesCosts.forEach((cost) => {
        bomItems.push({
          id: `b${index++}-${Date.now()}`,
          name: cost.name,
          qty: qty,
          type: "doorframes",
          unitPrice: cost.unitPrice,
          totalPrice: qty * cost.unitPrice,
          currency: cost.currency,
        });
      });
    } else {
      bomItems.push({
        id: `b${index++}-${Date.now()}`,
        name: `Base Price`,
        qty: qty,
        type: "doorframes",
        unitPrice: 0,
        totalPrice: 0,
        currency: "EUR",
      });
    }

    // Determine components from selected tower model or project fallback
    const towerObj = proj.towers?.find((t) => t.model === selectedModelName);
    const activeTowerBom = (towerObj?.components && towerObj.components.length > 0) ? towerObj.components : (proj.towerBOM || []);

    if (activeTowerBom && activeTowerBom.length > 0) {
      for (const item of activeTowerBom) {
        const totalQty = item.qty * qty;
        const compCosts =
          proj.internalsCosts?.filter((c) => c.componentName === item.name) || [];

        if (compCosts.length > 0) {
          compCosts.forEach((cost) => {
            bomItems.push({
              id: `b${index++}-${Date.now()}`,
              name: `${item.name} - ${cost.name}`,
              qty: totalQty,
              type: "internals",
              unitPrice: cost.unitPrice,
              totalPrice: totalQty * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push({
            id: `b${index++}-${Date.now()}`,
            name: item.name,
            qty: totalQty,
            type: "internals",
            unitPrice: 0,
            totalPrice: 0,
            currency: "EUR",
          });
        }
      }
      const genericCosts = proj.internalsCosts?.filter((c) => c.componentName === "ALL") || [];
      genericCosts.forEach((cost) => {
        bomItems.push({
          id: `b${index++}-${Date.now()}`,
          name: cost.name,
          qty: qty,
          type: "internals",
          unitPrice: cost.unitPrice,
          totalPrice: qty * cost.unitPrice,
          currency: cost.currency,
        });
      });
    } else {
      bomItems.push(
        {
          id: `b${index++}-${Date.now()}`,
          name: "Internal Lift",
          qty: qty,
          type: "internals",
          unitPrice: 0,
          totalPrice: 0,
          currency: "EUR",
        },
        {
          id: `b${index++}-${Date.now()}`,
          name: "Service Platforms",
          qty: qty * 3,
          type: "internals",
          unitPrice: 0,
          totalPrice: 0,
          currency: "EUR",
        },
        {
          id: `b${index++}-${Date.now()}`,
          name: "Aluminum Ladders",
          qty: qty * 5,
          type: "internals",
          unitPrice: 0,
          totalPrice: 0,
          currency: "EUR",
        },
      );
    }

    return bomItems;
  };

  const handleModelChange = (modelName: string) => {
    if (!selectedProject) return;
    const modelObj = availableModelsForProject.find((m) => m.model === modelName);
    const newQty = modelObj ? modelObj.count : 1;
    const unitSteel = selectedProject.qty > 0 ? Math.round(selectedProject.steel / selectedProject.qty) : 250;
    const unitFlanges = selectedProject.qty > 0 ? Math.round(selectedProject.flanges / selectedProject.qty) : 1;
    const calculatedSteel = unitSteel * newQty;
    const calculatedFlanges = unitFlanges * newQty;

    setNewRfqModel(modelName);
    setNewRfqQty(newQty);
    setNewRfqSteel(calculatedSteel);
    setNewRfqFlanges(calculatedFlanges);
    setNewRfqBOM(buildRfqBomItems(selectedProject, newQty, calculatedSteel, calculatedFlanges, modelName));
  };

  const handleQtyChange = (qtyInput: number) => {
    if (!selectedProject) return;
    const safeQty = Math.max(1, qtyInput);
    const unitSteel = selectedProject.qty > 0 ? Math.round(selectedProject.steel / selectedProject.qty) : 250;
    const unitFlanges = selectedProject.qty > 0 ? Math.round(selectedProject.flanges / selectedProject.qty) : 1;
    const calculatedSteel = unitSteel * safeQty;
    const calculatedFlanges = unitFlanges * safeQty;

    setNewRfqQty(safeQty);
    setNewRfqSteel(calculatedSteel);
    setNewRfqFlanges(calculatedFlanges);
    setNewRfqBOM(buildRfqBomItems(selectedProject, safeQty, calculatedSteel, calculatedFlanges, newRfqModel));
  };

  // Pre-fill values if project is selected in Create RFQ
  useEffect(() => {
    if (!newRfqProjectName) {
      setIncompleteProjectWarning(null);
      setBypassWarning(false);
      setReminderSent(false);
      return;
    }

    const proj = projectsDB.find((p) => p.name === newRfqProjectName);
    if (proj) {
      if (!proj.complete && !bypassWarning) {
        // Collect missing fields
        const missingFields = [];
        if (!proj.steelProvider) missingFields.push(t("conversion.detail.steelProvider"));
        if (!proj.steelContract) missingFields.push(t("conversion.detail.steelContract"));
        if (proj.logisticsCostPlatform === 0)
          missingFields.push(t("conversion.detail.logisticsCost"));

        setIncompleteProjectWarning(missingFields.join(", "));
      } else {
        setIncompleteProjectWarning(null);
        const models = proj.towers && proj.towers.length > 0 ? proj.towers : [{ model: proj.model || "Generic", count: proj.qty || 1, components: proj.towerBOM || [] }];
        const firstModel = models[0];
        const initialModel = firstModel.model;
        const initialQty = firstModel.count;

        const unitSteel = proj.qty > 0 ? Math.round(proj.steel / proj.qty) : 250;
        const unitFlanges = proj.qty > 0 ? Math.round(proj.flanges / proj.qty) : 1;
        const calculatedSteel = unitSteel * initialQty;
        const calculatedFlanges = unitFlanges * initialQty;

        setNewRfqModel(initialModel);
        setNewRfqQty(initialQty);
        setNewRfqSteel(calculatedSteel);
        setNewRfqFlanges(calculatedFlanges);
        setNewRfqProvider(proj.steelProvider || "");
        setNewRfqContract(proj.steelContract || "");
        setIsSteelLocked(true);
        setNewRfqFlangesProvider(proj.flangesProvider || "");
        setNewRfqFlangesContract(proj.flangesContract || "");
        setIsFlangesLocked(true);
        setNewRfqDoorFramesProvider(proj.doorFramesProvider || "");
        setNewRfqDoorFramesContract(proj.doorFramesContract || "");
        setIsDoorFramesLocked(true);
        setNewRfqInternalsProvider(proj.internalsProvider || "");
        setNewRfqInternalsContract(proj.internalsContract || "");
        setNewRfqInternalsAllocations(
          proj.internalsAllocations && proj.internalsAllocations.length > 0
            ? [...proj.internalsAllocations]
            : [
                {
                  id: `init-${Date.now()}`,
                  supplierName: proj.internalsProvider || "Lynxeo",
                  contractId: proj.internalsContract || "CTR-2027-LYNXEO-01",
                  packageCategory: getPackageNameForContract(proj.internalsContract, null, proj.internalsProvider, 0),
                },
              ],
        );
        setIsInternalsLocked(true);

        setNewRfqBOM(buildRfqBomItems(proj, initialQty, calculatedSteel, calculatedFlanges, initialModel));

        // Pre-fill Conversion items table
        setNewRfqConversionItems(
          BASE_CONVERSION_ITEMS.map((name, i) => ({
            id: `c${i}-${Date.now()}`,
            name,
          })),
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newRfqProjectName, bypassWarning]);

  if (location.pathname !== "/conversion") {
    return <Outlet />;
  }

  // Compute metrics
  const totalRfqsCount = rfqs.length;
  const pendingRfqsCount = rfqs.filter((r) => r.status === "Pendiente").length;
  const answeredRfqsCount = rfqs.filter((r) => r.status !== "Pendiente").length;

  const totalRfqsPct = 100;
  const pendingPct = totalRfqsCount > 0 ? Math.round((pendingRfqsCount / totalRfqsCount) * 100) : 0;
  const answeredPct =
    totalRfqsCount > 0 ? Math.round((answeredRfqsCount / totalRfqsCount) * 100) : 0;

  // Breakdown of answered RFQs
  const acceptedCount = rfqs.filter((r) => r.status === "Cotizado").length;
  const rejectedCount = rfqs.filter((r) => r.status === "Rechazado").length;
  const renegCount = rfqs.filter((r) => r.status === "En Re-negociación").length;

  const activeManufacturersCount = manufacturers.filter((m) => m.active).length;
  const totalManufacturersCount = manufacturers.length;

  // Calculate Average Coverage
  const totalCoverage = capabilities.reduce((acc, cap) => acc + cap.supportedModels.length, 0);
  const avgCoverage =
    totalManufacturersCount > 0
      ? Math.round((totalCoverage / totalManufacturersCount) * 10) / 10
      : 0;

  // Rejection reasons computation
  const rejectByCapacity = rfqs.filter((r) => r.rejectionReason === "capacity").length;
  const rejectByCosts = rfqs.filter((r) => r.rejectionReason === "costs").length;
  const rejectByLead = rfqs.filter((r) => r.rejectionReason === "leadTime").length;

  // Regions representation
  const regionCounts = manufacturers.reduce((acc: Record<string, number>, curr) => {
    acc[curr.region] = (acc[curr.region] || 0) + 1;
    return acc;
  }, {});

  // Handle Capability registration
  const handleRegisterCap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
    if (!selectedCapManuId) return;

    setCapabilities(
      capabilities.map((cap) => {
        if (cap.manufacturerId === selectedCapManuId) {
          return {
            ...cap,
            totalSections: newCapTotalSections,
            assignedSections: newCapAssignedSections,
            supportedModels: newCapModels,
          };
        }
        return cap;
      }),
    );

    // Reset form
    setSelectedCapManuId("");
    setNewCapTotalSections(100);
    setNewCapAssignedSections(0);
    setNewCapModels([]);
    setIsRegisteringCap(false);
    } finally { setIsSubmitting(false); }
  };

  // Add model to editing capabilities
  const handleAddModel = () => {
    if (!selectedModelToAdd || newCapModels.includes(selectedModelToAdd)) return;
    setNewCapModels([...newCapModels, selectedModelToAdd]);
  };

  // Remove model from editing capabilities
  const handleRemoveModel = (model: string) => {
    setNewCapModels(newCapModels.filter((m) => m !== model));
  };

  // Handle Adjudication (Supports Partial/Split Awards)
  const handleAwardRfq = async (awardedRfqId: string, projectRfqs: Rfq[], awardedQty: number) => {
    try {
      const awardedRfq = projectRfqs.find((r) => r.id === awardedRfqId);
      const proj = projectsDB.find((p) => p.name === awardedRfq?.project);
      if (!awardedRfq || !proj) return;

      const projectTotalQty = proj.qty;
      const alreadyAwardedQty = projectRfqs
        .filter((r) => r.status === "Adjudicado")
        .reduce((sum, r) => sum + r.qty, 0);
      const newTotalAwarded = alreadyAwardedQty + awardedQty;

      if (newTotalAwarded > projectTotalQty) {
        alert("Awarded quantity exceeds the total towers required by the project.");
        return;
      }

      // Update the awarded RFQ in DB if not a mock
      if (!awardedRfqId.startsWith("MOCK-")) {
        await updateRfqStatus({
          data: { rfqId: awardedRfqId, status: "Adjudicado", capable: true, awardedQty },
        });
      }

      const isFullyAwarded = newTotalAwarded >= projectTotalQty;

      const updates = projectRfqs.map(async (r) => {
        if (r.id === awardedRfqId) {
          return { ...r, status: "Adjudicado" as const, capable: true, qty: awardedQty };
        } else if (r.status === "Cotizado" && isFullyAwarded) {
          if (!r.id.startsWith("MOCK-")) {
            await updateRfqStatus({
              data: {
                rfqId: r.id,
                status: "No Asignado",
                rejectionReason: "Capacity fulfilled by other bidders",
              },
            });
          }
          return {
            ...r,
            status: "No Asignado" as const,
            rejectionReason: "Capacity fulfilled by other bidders",
          };
        }
        return r;
      });

      const newRfqsStateForProject = await Promise.all(updates);

      // Update local state
      if (awardedRfqId.startsWith("MOCK-")) {
        setMockRfqs((prev) =>
          prev
            ? prev.map((r) => {
              const match = newRfqsStateForProject.find((pr) => pr.id === r.id);
              return match || r;
            })
            : null,
        );
      } else {
        setRfqs((prev) =>
          prev.map((r) => {
            const match = newRfqsStateForProject.find((pr) => pr.id === r.id);
            return match || r;
          }),
        );
      }

      setSplitAwardDialogOpen(false);
      setSplitAwardTarget(null);

      alert(`Offer awarded successfully! ${awardedQty} towers assigned.`);

      if (isFullyAwarded) {
        setIsComparingRfqs(false);
      }
    } catch (err) {
      console.error("Failed to award RFQ", err);
      alert("Hubo un error al adjudicar la oferta.");
    }
  };

  // Handle RFQ creation submission � persists to DB
  const handleCreateRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
    if (!newRfqProjectName) {
      alert("Please select a project.");
      return;
    }
    if (newRfqManufacturers.length === 0) {
      alert("Please select at least one qualified manufacturer to dispatch the RFQ.");
      return;
    }

    const newCreatedRfqs: Rfq[] = [];

    for (let index = 0; index < newRfqManufacturers.length; index++) {
      const manuName = newRfqManufacturers[index];
      const manuObj = manufacturers.find((m) => m.name === manuName);
      const newId = `RFQ-${new Date().getFullYear()}-${String(rfqs.length + 1 + index).padStart(3, "0")}`;

      const estGrossSteel = Math.round(newRfqSteel * 1.03);
      const flangeBomItem = newRfqBOM.find((b) => b.type === "flanges");
      const defaultFlangeCur = flangeBomItem?.currency || "EUR";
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
        grossSteel: estGrossSteel,
        scrapRate: 3.0,
        flanges: newRfqFlanges,
        flangeCurrency: defaultFlangeCur,
        flangeExchangeRate: 1.0,
        steelProvider: newRfqProvider,
        steelContract: newRfqContract,
        flangesProvider: newRfqFlangesProvider,
        flangesContract: newRfqFlangesContract,
        doorFramesProvider: newRfqDoorFramesProvider,
        doorFramesContract: newRfqDoorFramesContract,
        internalsProvider: newRfqInternalsAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqInternalsProvider,
        internalsContract: newRfqInternalsAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqInternalsContract,
        internalsContracts: [...newRfqInternalsAllocations],
        logisticsCostLadder: 0,
        logisticsCostPlatform: 0,
        logisticsCostLift: 0,
        consolidatedBOM: [...newRfqBOM],
        conversionItems: [...newRfqConversionItems],
      };

      // Persist to database
      try {
        await createConversionRfq({
          data: {
            id: newId,
            project: newRfqProjectName,
            manufacturerId: manuObj?.id,
            manufacturerName: manuName,
            model: newRfqModel,
            qty: newRfqQty,
            steelTonnage: newRfqSteel,
            grossSteelTonnage: estGrossSteel,
            flangesTonnage: newRfqFlanges,
            flangeCurrency: defaultFlangeCur,
            flangeExchangeRate: 1.0,
            steelProvider: newRfqProvider,
            steelContract: newRfqContract,
            flangesProvider: newRfqFlangesProvider,
            flangesContract: newRfqFlangesContract,
            doorFramesProvider: newRfqDoorFramesProvider,
            doorFramesContract: newRfqDoorFramesContract,
            internalsProvider: newRfqInternalsAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqInternalsProvider,
            internalsContract: newRfqInternalsAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqInternalsContract,
            internalsContracts: newRfqInternalsAllocations,
            bomItems: newRfqBOM.map((b) => {
              let assignedContractId = null;
              if (b.type === "steel") assignedContractId = newRfqContract;
              else if (b.type === "flanges") assignedContractId = newRfqFlangesContract;
              else if (b.type === "doorframes") assignedContractId = newRfqDoorFramesContract;
              else if (b.type === "internals") {
                const matched = newRfqInternalsAllocations.find((a) =>
                  a.packageCategory && (b.name.toLowerCase().includes(a.packageCategory.toLowerCase()) || a.packageCategory.toLowerCase().includes(b.name.toLowerCase()))
                );
                assignedContractId = matched ? matched.contractId : (newRfqInternalsAllocations[0]?.contractId || newRfqInternalsContract);
              }
              return {
                ...b,
                assignedContractId,
              };
            }) as any,
            conversionItems: newRfqConversionItems,
          },
        });
        newCreatedRfqs.push(newRfq);
      } catch (err) {
        console.error("Failed to save RFQ:", err);
        // Still add to local state so user sees it even if DB fails
        newCreatedRfqs.push(newRfq);
      }
    }

    setRfqs([...newCreatedRfqs, ...rfqs]);

    // Reset form states
    setNewRfqProjectName("");
    setNewRfqManufacturers([]);
    setNewRfqProvider("");
    setNewRfqContract("");
    setIsSteelLocked(true);
    setNewRfqFlangesProvider("");
    setNewRfqFlangesContract("");
    setIsFlangesLocked(true);
    setNewRfqDoorFramesProvider("");
    setNewRfqDoorFramesContract("");
    setIsDoorFramesLocked(true);
    setNewRfqInternalsProvider("");
    setNewRfqInternalsContract("");
    setNewRfqInternalsAllocations([]);
    setIsInternalsLocked(true);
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
    } finally { setIsSubmitting(false); }
  };

  // Active contracts filtered by selected provider
  const filteredContracts = steelContractsDB.filter(
    (c) => c.status === "active" && (newRfqProvider ? c.supplierName === newRfqProvider : true),
  );
  const filteredFlangesContracts = flangesContractsDB.filter(
    (c) => c.status === "active" && (newRfqFlangesProvider ? c.supplierName === newRfqFlangesProvider : true),
  );
  const filteredDoorFramesContracts = doorFramesContractsDB.filter(
    (c) => c.status === "active" && (newRfqDoorFramesProvider ? c.supplierName === newRfqDoorFramesProvider : true),
  );
  const filteredInternalsContracts = internalsContractsDB.filter(
    (c) => c.status === "active" && (newRfqInternalsProvider ? c.supplierName === newRfqInternalsProvider : true),
  );

  // Merge mockRfqs for visual testing
  const allRfqs = [...rfqs, ...(mockRfqs || [])].filter(
    (v, i, a) => a.findIndex((t) => t.id === v.id) === i,
  );

  // Filters calculation
  const filteredRfqs = allRfqs.filter((rfq) => {
    // 1. Interactive KPI Filters
    if (rfqFilter === "pending" && rfq.status !== "Pendiente") return false;
    if (rfqFilter === "answered" && rfq.status === "Pendiente") return false;

    // 2. Column Level Filters
    if (filterId && !rfq.id.toLowerCase().includes(filterId.toLowerCase())) return false;
    if (
      filterProject &&
      !rfq.project.toLowerCase().includes(filterProject.toLowerCase()) &&
      !rfq.manufacturer.toLowerCase().includes(filterProject.toLowerCase()) &&
      !rfq.id.toLowerCase().includes(filterProject.toLowerCase())
    )
      return false;
    if (
      filterManufacturer &&
      !rfq.manufacturer.toLowerCase().includes(filterManufacturer.toLowerCase())
    )
      return false;
    const displayDate = rfq.date.includes("-") ? rfq.date.split("-").reverse().join("/") : rfq.date;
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
    const cap = capabilities.find((c) => c.manufacturerId === manuId);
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

  const isRfqTab = tab === "rfqs";

  return (
    <PageShell
      title={isRfqTab ? "Conversion RFQs" : t("conversion.title")}
      subtitle={isRfqTab ? "Tower fabrication sourcing, quote comparison & dual-award allocation" : t("conversion.subtitle")}
      className={
        isRfqTab
          ? "px-4 py-3 lg:px-6 max-w-[1750px] mx-auto h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden"
          : undefined
      }
      headerClassName={
        isRfqTab
          ? "flex flex-wrap items-center justify-between gap-3 mb-2 shrink-0"
          : undefined
      }
      actions={
        isRfqTab ? (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsComparingRfqs(true)}
              className="h-8 px-3 text-xs flex items-center gap-1.5 border-border hover:bg-muted/50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-blue-500" />
              <span>Compare Offers</span>
            </Button>
            <Button
              size="sm"
              onClick={() => setIsCreatingRfq(true)}
              className="h-8 px-3 text-xs flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New RFQ</span>
            </Button>
          </div>
        ) : undefined
      }
    >
      <Tabs
        value={tab}
        onValueChange={handleTabChange}
        className={isRfqTab ? "w-full flex-1 flex flex-col min-h-0" : "w-full"}
      >
        {/* TAB 1: DASHBOARD PANEL */}
        <TabsContent value="dashboard" className="space-y-6">
          {(() => {
            // --- DATA CALCULATIONS ---
            // Projects with 32-week limit calculation – with real lat/lng for Leaflet
            const projectsTimeData = [
              {
                name: "Parque Eólico Vientos del Sur",
                weeks: 38,
                location: "Patagonia, Argentina",
                lat: -51.0,
                lng: -69.5,
                sections: 45,
                model: "SG-145 120m",
                steelProvider: "ArcelorMittal",
              },
              {
                name: "Ampliación Norte",
                weeks: 26,
                location: "Zaragoza, España",
                lat: 41.65,
                lng: -0.88,
                sections: 24,
                model: "V150 110m",
                steelProvider: "NLMK",
              },
              {
                name: "Renovación Costa Este",
                weeks: 15,
                location: "Texas, EE.UU.",
                lat: 31.5,
                lng: -99.0,
                sections: 36,
                model: "GE-137 90m",
                steelProvider: "ThyssenKrupp",
              },
            ];
            const delayedProjects = projectsTimeData.filter((p) => p.weeks < 32).length;

            const handleTriggerAcceleration = (projName: string) => {
              if (triggeredAccelerations.includes(projName)) return;
              setTriggeredAccelerations([...triggeredAccelerations, projName]);
            };

            return (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* ROW 1: CONVERSION KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div
                      className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity"
                      style={{ background: "#3b82f6", filter: "blur(20px)" }}
                    />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                          {t("conversion.totalRequested")}
                        </p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">
                          {totalRfqsCount}
                        </p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-blue-500">
                          <ArrowUpRight className="h-3.5 w-3.5" /> 100% Volumen
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-blue-500/10">
                        <FileText className="h-6 w-6 text-blue-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>

                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div
                      className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity"
                      style={{ background: "#10b981", filter: "blur(20px)" }}
                    />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                          {t("conversion.dash.kpi.rfqRate")}
                        </p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">
                          {answeredPct}%
                        </p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-emerald-500">
                          {answeredRfqsCount} / {totalRfqsCount} Respuestas
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-emerald-500/10">
                        <Activity className="h-6 w-6 text-emerald-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>

                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div
                      className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity"
                      style={{ background: "#ef4444", filter: "blur(20px)" }}
                    />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                          {t("conversion.dash.kpi.leadTime")}
                        </p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">
                          {delayedProjects}
                        </p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-rose-500">
                          <AlertTriangle className="h-3.5 w-3.5" /> {t("conversion.dash.kpi.criticalRisk")}
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-rose-500/10">
                        <Clock className="h-6 w-6 text-rose-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>

                  <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] transition-all rounded-2xl group">
                    <div
                      className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity"
                      style={{ background: "#8b5cf6", filter: "blur(20px)" }}
                    />
                    <div className="p-5 flex items-start justify-between relative z-10">
                      <div>
                        <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                          {t("conversion.dash.kpi.activeManuMain")}
                        </p>
                        <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">
                          {activeManufacturersCount}
                        </p>
                        <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-purple-500">
                          {t("conversion.dash.kpi.qualified").replace("{{total}}", totalManufacturersCount.toString())}
                        </div>
                      </div>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner bg-purple-500/10">
                        <Factory className="h-6 w-6 text-purple-500" strokeWidth={2} />
                      </div>
                    </div>
                  </Card>
                </div>

                {/* ROW 2: ACTION CENTER & LEAD TIMES */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Action Center */}
                  <Card className="lg:col-span-1 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm overflow-hidden flex flex-col">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="h-5 w-5 text-rose-500" />
                        <CardTitle className="text-base font-bold">{t("conversion.dash.actionCenter.title")}</CardTitle>
                      </div>
                      <CardDescription>{t("conversion.dash.actionCenter.sub")}</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 flex-1 overflow-y-auto">
                      <div className="divide-y divide-border/50">
                        <div 
                          className="p-4 hover:bg-muted/20 transition-colors cursor-pointer group"
                          onClick={() => {
                            handleTabChange("rfqs");
                            setRfqFilter("pending");
                            setFilterProject("");
                            setFilterId("");
                            setFilterManufacturer("");
                          }}
                        >
                          <div className="flex justify-between items-start mb-1">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                              {t("conversion.dash.actionCenter.attention")}
                            </span>
                            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {t("conversion.dash.actionCenter.time2h")}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-foreground group-hover:text-amber-500 transition-colors">
                            {pendingRfqsCount} {t("conversion.dash.actionCenter.pendingRfqs")}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {t("conversion.dash.actionCenter.pendingDesc")}
                          </p>
                        </div>

                        <div 
                          className="p-4 hover:bg-muted/20 transition-colors cursor-pointer group"
                          onClick={() => {
                            handleTabChange("rfqs");
                            setRfqFilter("all");
                            setFilterProject("Renovación Costa Este");
                            setFilterId("");
                            setFilterManufacturer("");
                          }}
                        >
                          <div className="flex justify-between items-start mb-1">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
                              {t("conversion.dash.actionCenter.risk")}
                            </span>
                            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {t("conversion.dash.actionCenter.time5h")}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-foreground group-hover:text-rose-500 transition-colors">
                            Renovación Costa Este
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {t("conversion.dash.actionCenter.riskDesc")}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Lead Time Radar */}
                  <Card className="lg:col-span-2 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <CardTitle className="text-base font-bold flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        {t("conversion.dash.radar.title")}
                      </CardTitle>
                      <CardDescription>
                        {t("conversion.dash.radar.sub")}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-6">
                      {projectsTimeData.map((proj) => {
                        const isDelayed = proj.weeks < 32;
                        const pctValue = Math.min((proj.weeks / 50) * 100, 100);

                        return (
                          <div key={proj.name} className="space-y-1.5 relative">
                            <div className="flex justify-between items-center text-xs">
                              <span className="font-semibold text-foreground">{proj.name}</span>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${isDelayed
                                      ? "bg-red-500/10 text-red-400"
                                      : "bg-emerald-500/10 text-emerald-400"
                                    }`}
                                >
                                  {proj.weeks} {t("conversion.dash.radar.weeksRemaining").toLowerCase()}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-3.5 bg-muted rounded-full overflow-hidden relative">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${isDelayed ? "bg-rose-500" : "bg-emerald-500"
                                    }`}
                                  style={{ width: `${pctValue}%` }}
                                />
                                <div
                                  className="absolute top-0 bottom-0 border-l-2 border-dashed border-rose-600 z-10"
                                  style={{ left: `${(32 / 50) * 100}%` }}
                                  title="32-week limit"
                                />
                              </div>

                              {isDelayed && (
                                <Button
                                  size="sm"
                                  variant={
                                    triggeredAccelerations.includes(proj.name)
                                      ? "secondary"
                                      : "destructive"
                                  }
                                  onClick={() => handleTriggerAcceleration(proj.name)}
                                  disabled={triggeredAccelerations.includes(proj.name)}
                                  className="h-7 text-[10px] font-semibold px-3 rounded-md transition-all duration-200"
                                >
                                  {triggeredAccelerations.includes(proj.name)
                                    ? "Acelerando..."
                                    : "Fast-Track"}
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                </div>

                {/* ACTIONS */}
                <div className="flex justify-end">
                  {/* Quick Actions */}
                  <Card className="w-full md:w-[400px] bg-white/5 border-white/10 flex flex-col justify-between rounded-2xl border-border/50 backdrop-blur-md shadow-sm">
                    <CardHeader className="bg-muted/10 border-b pb-4">
                      <CardTitle className="text-base font-bold flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        {t("conversion.dash.actions.title")}
                      </CardTitle>
                      <CardDescription>Quick shortcuts</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-1 flex flex-col justify-center p-6">
                      <Button
                        onClick={() => setIsCreatingRfq(true)}
                        className="w-full flex items-center justify-between h-12 bg-primary hover:bg-primary/90 text-white rounded-xl transition duration-200"
                      >
                        <span className="font-semibold text-sm">
                          {t("conversion.dash.actions.createRfq")}
                        </span>
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => handleTabChange("manufacturers")}
                        className="w-full flex items-center justify-between h-12 border-white/10 hover:bg-white/5 text-foreground rounded-xl transition duration-200"
                      >
                        <span className="font-semibold text-sm">
                          {t("conversion.dash.actions.registerSupplier")}
                        </span>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              </div>
            );
          })()}
        </TabsContent>

        {/* TAB 2: RFQs (MAIN LOG) - HIGH DENSITY 1-SCREEN VIEWPORT */}
        <TabsContent value="rfqs" className="flex-1 flex flex-col min-h-0 mt-0 space-y-2">
          {(() => {
            const projectGroups = filteredRfqs.reduce(
              (acc, rfq) => {
                if (!acc[rfq.project]) acc[rfq.project] = [];
                acc[rfq.project].push(rfq);
                return acc;
              },
              {} as Record<string, any[]>,
            );

            const allProjectKeys = Object.keys(projectGroups);
            const isAllExpanded = allProjectKeys.length > 0 && allProjectKeys.every((k) => expandedProjects[k]);

            const handleToggleExpandAll = () => {
              if (isAllExpanded) {
                setExpandedProjects({});
              } else {
                const nextState: Record<string, boolean> = {};
                allProjectKeys.forEach((k) => { nextState[k] = true; });
                setExpandedProjects(nextState);
              }
            };

            const awardedCount = allRfqs.filter((r) => r.status === "Adjudicado").length;

            return (
              <>
                {/* 1. COMPACT KPI & FILTER STRIP */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-1.5 px-3 rounded-lg border border-border/80 bg-muted/20 backdrop-blur-sm shrink-0">
                  {/* Status Pills */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => { setRfqFilter("all"); setFilterStatus("all"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        rfqFilter === "all" && filterStatus === "all"
                          ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      All ({allRfqs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setRfqFilter("pending"); setFilterStatus("all"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        rfqFilter === "pending"
                          ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      Pending ({pendingRfqsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setRfqFilter("all"); setFilterStatus("Cotizado"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        filterStatus === "Cotizado"
                          ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      Quoted ({acceptedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setRfqFilter("all"); setFilterStatus("Adjudicado"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        filterStatus === "Adjudicado"
                          ? "bg-primary/20 text-primary border border-primary/30 font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      Awarded ({awardedCount})
                    </button>
                  </div>

                  {/* Filter Controls & Search */}
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                      <Input
                        value={filterProject}
                        onChange={(e) => setFilterProject(e.target.value)}
                        placeholder="Search project, supplier, or RFQ..."
                        className="h-7 w-60 pl-8 pr-6 text-xs bg-background/80 border-border rounded-md"
                      />
                      {filterProject && (
                        <button
                          type="button"
                          onClick={() => setFilterProject("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs"
                        >
                          ×
                        </button>
                      )}
                    </div>

                    <select
                      value={filterCapable}
                      onChange={(e) => setFilterCapable(e.target.value)}
                      className="h-7 text-xs rounded-md border border-border bg-background/80 text-foreground px-2 focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <option value="all">Capability: All</option>
                      <option value="yes">Confirmed</option>
                      <option value="no">Rejected</option>
                      <option value="pending">TBC</option>
                    </select>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleToggleExpandAll}
                      className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground border-border/80 bg-background/80"
                    >
                      {isAllExpanded ? "Collapse All" : "Expand All"}
                    </Button>
                  </div>
                </div>

                {/* 2. MAIN TABLE CARD (Fills 100% remaining viewport height) */}
                <Card className="flex-1 min-h-0 flex flex-col bg-card/60 border border-border/80 shadow-sm rounded-lg overflow-hidden">
                  <div className="flex-1 min-h-0 overflow-y-auto">
                    <Table className="relative w-full border-collapse">
                      <TableHeader className="sticky top-0 z-10 bg-background/95 backdrop-blur-md border-b border-border shadow-xs">
                        <TableRow className="h-8 border-none hover:bg-transparent">
                          <TableHead className="w-8 p-0 text-center"></TableHead>
                          <TableHead className="w-28 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 pl-2">
                            RFQ ID
                          </TableHead>
                          <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                            Project / Supplier
                          </TableHead>
                          <TableHead className="w-32 text-center text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                            Volume
                          </TableHead>
                          <TableHead className="w-28 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                            Date & Age
                          </TableHead>
                          <TableHead className="w-28 text-center text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                            Capability
                          </TableHead>
                          <TableHead className="w-32 text-center text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                            Status
                          </TableHead>
                          <TableHead className="w-20 text-right pr-3 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                            Actions
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allProjectKeys.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                              No RFQs match your filter criteria.
                            </TableCell>
                          </TableRow>
                        ) : (
                          allProjectKeys.map((projectName) => {
                            const groupRfqs = projectGroups[projectName];
                            const proj = projectsDB.find((p) => p.name === projectName);
                            const totalQty =
                              proj?.qty || groupRfqs.reduce((max, r) => Math.max(max, r.qty), 0);
                            const awardedQty = groupRfqs
                              .filter((r) => r.status === "Adjudicado")
                              .reduce((sum, r) => sum + r.qty, 0);
                            const isExpanded = !!expandedProjects[projectName];

                            const hasPending = groupRfqs.some((r) => r.status === "Pendiente");
                            const hasReview = groupRfqs.some((r) => r.status === "En Revisión");
                            const isFullyAwarded = awardedQty >= totalQty && totalQty > 0;

                            return (
                              <Fragment key={projectName}>
                                {/* MASTER PROJECT ROW */}
                                <TableRow
                                  onClick={() =>
                                    setExpandedProjects((prev) => ({
                                      ...prev,
                                      [projectName]: !prev[projectName],
                                    }))
                                  }
                                  className="h-8.5 cursor-pointer border-b border-border/70 hover:bg-muted/30 bg-muted/10 transition-colors group select-none"
                                >
                                  <TableCell className="w-8 p-0 text-center text-muted-foreground">
                                    <div className="flex justify-center transition-transform duration-200">
                                      {isExpanded ? (
                                        <ChevronDown className="h-4 w-4 text-primary" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell colSpan={2} className="py-1 pl-2">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-xs text-foreground tracking-tight">
                                        {projectName}
                                      </span>
                                      {proj?.model && (
                                        <span className="text-[10px] text-muted-foreground font-mono bg-background/80 px-1.5 py-0.2 rounded border border-border/60">
                                          {proj.model}
                                        </span>
                                      )}
                                      <span className="text-[10px] font-normal text-muted-foreground bg-background px-1.5 py-0.2 rounded-full border border-border">
                                        {groupRfqs.length} {groupRfqs.length === 1 ? "offer" : "offers"}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-1 text-center">
                                    <Badge
                                      variant={isFullyAwarded ? "default" : "outline"}
                                      className={`text-[10px] py-0 px-2 h-5 font-mono ${
                                        isFullyAwarded
                                          ? "bg-emerald-600/90 text-white border-transparent"
                                          : "bg-primary/5 text-primary border-primary/20"
                                      }`}
                                    >
                                      {awardedQty} / {totalQty} Towers
                                    </Badge>
                                  </TableCell>
                                  <TableCell colSpan={3} className="py-1">
                                    <div className="flex items-center justify-center gap-1.5">
                                      {hasPending && (
                                        <Badge
                                          variant="outline"
                                          className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          Awaiting Supplier
                                        </Badge>
                                      )}
                                      {hasReview && (
                                        <Badge
                                          variant="outline"
                                          className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          Needs Review
                                        </Badge>
                                      )}
                                      {isFullyAwarded && (
                                        <Badge
                                          variant="outline"
                                          className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          Fully Awarded
                                        </Badge>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-1 text-right pr-3">
                                    <span className="text-[11px] text-primary group-hover:underline font-medium">
                                      {isExpanded ? "Collapse" : "View"}
                                    </span>
                                  </TableCell>
                                </TableRow>

                                {/* SUPPLIER SUB-ROWS */}
                                {isExpanded &&
                                  groupRfqs.map((rfq) => {
                                    const days = Math.max(
                                      0,
                                      Math.floor(
                                        (new Date().getTime() - new Date(rfq.date).getTime()) /
                                          (1000 * 3600 * 24),
                                      ),
                                    );
                                    return (
                                      <TableRow
                                        key={rfq.id}
                                        onClick={() => setSelectedRfq(rfq)}
                                        className="h-8 cursor-pointer border-b border-border/40 hover:bg-primary/5 bg-background/50 transition-colors group select-none"
                                      >
                                        <TableCell className="w-8 p-0"></TableCell>
                                        <TableCell className="py-1 pl-2 font-mono text-[11px] text-muted-foreground group-hover:text-primary transition-colors">
                                          {rfq.id.slice(0, 12)}
                                        </TableCell>
                                        <TableCell className="py-1">
                                          <div className="flex items-center gap-2">
                                            <div
                                              className={`w-1.5 h-1.5 rounded-full ${
                                                rfq.status === "Adjudicado"
                                                  ? "bg-emerald-500"
                                                  : rfq.status === "Cotizado"
                                                  ? "bg-blue-500"
                                                  : "bg-amber-500"
                                              }`}
                                            />
                                            <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                                              {rfq.manufacturer}
                                            </span>
                                          </div>
                                        </TableCell>
                                        <TableCell className="py-1 text-center">
                                          <div className="flex flex-col items-center justify-center gap-0.5">
                                            <Badge
                                              variant="outline"
                                              className="font-mono text-[10.5px] py-0 h-4.5 bg-background text-foreground/80 border-border"
                                            >
                                              {rfq.qty} WTG
                                            </Badge>
                                            {rfq.steel ? (
                                              <span className="text-[9.5px] text-muted-foreground font-mono leading-none whitespace-nowrap">
                                                {rfq.steel}t net · <span className="text-primary font-medium">{rfq.grossSteel || Math.round(rfq.steel * 1.03)}t gross</span>
                                              </span>
                                            ) : null}
                                          </div>
                                        </TableCell>
                                        <TableCell className="py-1">
                                          <div className="flex items-center gap-1.5 text-[11px]">
                                            <span className="text-muted-foreground">
                                              {rfq.date.includes("-")
                                                ? rfq.date.split("-").reverse().join("/")
                                                : rfq.date}
                                            </span>
                                            <span
                                              className={`text-[9.5px] px-1 rounded font-medium ${
                                                rfq.status === "Pendiente"
                                                  ? "bg-amber-500/10 text-amber-500"
                                                  : "bg-muted text-muted-foreground"
                                              }`}
                                            >
                                              {days}d
                                            </span>
                                          </div>
                                        </TableCell>
                                        <TableCell className="py-1 text-center">
                                          {rfq.capable === true && (
                                            <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 text-[9.5px] py-0 h-4.5">
                                              Confirmed
                                            </Badge>
                                          )}
                                          {rfq.capable === false && (
                                            <Badge className="bg-rose-500/10 text-rose-500 border-rose-500/20 text-[9.5px] py-0 h-4.5">
                                              Rejected
                                            </Badge>
                                          )}
                                          {rfq.capable === null && (
                                            <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 text-[9.5px] py-0 h-4.5">
                                              TBC
                                            </Badge>
                                          )}
                                        </TableCell>
                                        <TableCell className="py-1 text-center">
                                          {rfq.status === "Cotizado" && (
                                            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                                              Quoted
                                            </span>
                                          )}
                                          {rfq.status === "En Revisión" && (
                                            <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                                              Under Review
                                            </span>
                                          )}
                                          {rfq.status === "Adjudicado" && (
                                            <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-500/15 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                                              Awarded
                                            </span>
                                          )}
                                          {rfq.status === "Pendiente" && (
                                            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                              Pending
                                            </span>
                                          )}
                                          {rfq.status === "Rechazado" && (
                                            <span className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                                              Rejected
                                            </span>
                                          )}
                                          {rfq.status === "No Asignado" && (
                                            <span className="text-[11px] text-muted-foreground font-medium">
                                              Unassigned
                                            </span>
                                          )}
                                        </TableCell>
                                        <TableCell className="py-1 text-right pr-2">
                                          <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              title="Edit RFQ"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setEditRfqData({
                                                  id: rfq.id,
                                                  project: rfq.project,
                                                  originalStatus: rfq.status,
                                                  status: rfq.status,
                                                  originalQty: rfq.qty,
                                                  qty: rfq.qty,
                                                  wasAwarded: rfq.status === "Adjudicado",
                                                  justification: "",
                                                });
                                                setEditRfqOpen(true);
                                              }}
                                              className="h-6 w-6 text-muted-foreground hover:text-blue-500 hover:bg-blue-500/10"
                                            >
                                              <Pencil className="h-3 w-3" />
                                            </Button>
                                            <Button
                                              variant="ghost"
                                              size="icon"
                                              title="Delete RFQ"
                                              onClick={async (e) => {
                                                e.stopPropagation();
                                                if (
                                                  window.confirm(
                                                    "Are you sure you want to permanently delete this RFQ?",
                                                  )
                                                ) {
                                                  try {
                                                    await deleteConversionRfq({
                                                      data: { rfqId: rfq.id },
                                                    });
                                                    setRfqs(rfqs.filter((r) => r.id !== rfq.id));
                                                  } catch (err) {
                                                    alert("Error deleting RFQ.");
                                                  }
                                                }
                                              }}
                                              className="h-6 w-6 text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </Button>
                                          </div>
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                              </Fragment>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {/* 3. COMPACT FOOTER STATUS BAR */}
                  <div className="h-7 px-3 border-t border-border bg-muted/20 flex items-center justify-between text-[11px] text-muted-foreground shrink-0 select-none">
                    <div>
                      Showing <strong className="text-foreground">{filteredRfqs.length}</strong> offers across{" "}
                      <strong className="text-foreground">{allProjectKeys.length}</strong> projects
                    </div>
                    <div className="flex items-center gap-3">
                      <span>
                        Awarded: <strong className="text-emerald-500">{awardedCount}</strong>
                      </span>
                      <span className="opacity-40">•</span>
                      <span>
                        Pending: <strong className="text-amber-500">{pendingRfqsCount}</strong>
                      </span>
                      <span className="opacity-40">•</span>
                      <span>
                        Quoted: <strong className="text-blue-500">{acceptedCount}</strong>
                      </span>
                    </div>
                  </div>
                </Card>
              </>
            );
          })()}
        </TabsContent>

        {/* TAB 3: HISTORY DASHBOARD */}
        <TabsContent value="history" className="space-y-6">
          <ConversionHistoryTab rfqs={rfqs} />
        </TabsContent>

        {/* TAB 4: MANUFACTURERS LIST */}
        <TabsContent value="manufacturers" className="space-y-6">
          <ConversionManufacturersTab
            manufacturers={manufacturers}
            setManufacturers={setManufacturers}
          />
        </TabsContent>

        {/* TAB 4: TECHNICAL CAPABILITIES */}
        <TabsContent value="capabilities" className="space-y-6">
          <Card className="bg-white/5 border-white/10">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[16px] text-foreground">
                  {t("conversion.cap.title")}
                </CardTitle>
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
                    <TableHead className="font-semibold text-muted-foreground">
                      {t("conversion.cap.col.manu")}
                    </TableHead>
                    <TableHead className="font-semibold text-muted-foreground">
                      Remaining Capacity (%)
                    </TableHead>
                    <TableHead className="font-semibold text-muted-foreground">
                      Sections (Assigned / Total)
                    </TableHead>
                    <TableHead className="font-semibold text-muted-foreground">
                      {t("conversion.cap.col.models")}
                    </TableHead>
                    <TableHead className="font-semibold text-muted-foreground text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {capabilities.map((cap) => {
                    const manufacturer = manufacturers.find((m) => m.id === cap.manufacturerId);
                    if (!manufacturer) return null;

                    const remanentCount = cap.totalSections - cap.assignedSections;
                    const remanentPct =
                      cap.totalSections > 0
                        ? Math.max(0, Math.round((remanentCount / cap.totalSections) * 100))
                        : 0;

                    return (
                      <TableRow
                        key={cap.manufacturerId}
                        className="border-b border-white/5 hover:bg-white/5"
                      >
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">{manufacturer.name}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {manufacturer.region} • {manufacturer.country}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3 w-48">
                            <Progress value={remanentPct} className="h-2 flex-1 bg-white/10" />
                            <span className="text-[12px] font-bold text-foreground">
                              {remanentPct}%
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-foreground font-medium">
                            {cap.assignedSections}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {" "}
                            / {cap.totalSections} secciones
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {cap.supportedModels.length > 0 ? (
                              cap.supportedModels.map((model) => (
                                <Badge
                                  key={model}
                                  variant="outline"
                                  className="bg-primary/5 border-primary/20 text-foreground text-[10px] py-0.5 px-2"
                                >
                                  {model}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-muted-foreground text-xs">
                                {t("conversion.cap.noCap")}
                              </span>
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
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    {t("conversion.col.project")}
                  </span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.project}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    {t("conversion.col.manufacturer")}
                  </span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.manufacturer}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    {t("conversion.detail.sent")}
                  </span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.date}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    {t("conversion.detail.currentStatus")}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {selectedRfq.status === "Cotizado" && (
                      <span className="text-emerald-400 font-semibold text-sm">Quoted</span>
                    )}
                    {selectedRfq.status === "Pendiente" && (
                      <span className="text-yellow-500 font-semibold text-sm">Pending</span>
                    )}
                    {selectedRfq.status === "En Re-negociación" && (
                      <span className="text-blue-400 font-semibold text-sm">Under Negotiation</span>
                    )}
                    {selectedRfq.status === "Rechazado" && (
                      <span className="text-red-400 font-semibold text-sm">
                        Rejected -{" "}
                        {selectedRfq.rejectionReason
                          ? t(`conversion.reason.${selectedRfq.rejectionReason}` as any)
                          : ""}
                      </span>
                    )}
                    {selectedRfq.status === "No Asignado" && (
                      <span className="text-gray-400 font-semibold text-sm">
                        Unassigned - Capacity allocated to other bidders
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Net Weight (NX)
                  </span>
                  <div className="text-sm font-semibold font-mono mt-0.5">
                    {selectedRfq.steel ? `${selectedRfq.steel.toLocaleString()} t` : "-"}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <span>Gross Weight (TM)</span>
                    <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.2 rounded font-mono font-medium">
                      +{selectedRfq.scrapRate ?? 3.0}% scrap
                    </span>
                  </span>
                  <div className="text-sm font-semibold font-mono mt-0.5 text-primary">
                    {selectedRfq.grossSteel
                      ? `${selectedRfq.grossSteel.toLocaleString()} t`
                      : selectedRfq.steel
                      ? `${Math.round(selectedRfq.steel * 1.03).toLocaleString()} t`
                      : "-"}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <span>Flanges Currency & FX</span>
                  </span>
                  <div className="text-sm font-semibold font-mono mt-0.5 flex items-center gap-2">
                    <span className="text-foreground">{selectedRfq.flangeCurrency || "EUR"}</span>
                    {selectedRfq.flangeCurrency && selectedRfq.flangeCurrency !== "EUR" && (
                      <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.2 rounded font-mono font-medium">
                        FX TM: {selectedRfq.flangeExchangeRate || (selectedRfq.flangeCurrency === "USD" ? 1.08 : 7.82)}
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
                    <div className="text-sm font-bold text-red-300">Rejection Reason</div>
                    <p className="text-xs text-red-200/80">
                      The manufacturer has declined to participate quoting the following reason:{" "}
                      <strong>
                        {selectedRfq.rejectionReason
                          ? t(`conversion.reason.${selectedRfq.rejectionReason}` as any)
                          : ""}
                      </strong>
                      .
                    </p>
                  </div>
                </div>
              )}

              {/* Dynamic BOM Table */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-border/50 pb-2 text-foreground">
                  Materials to Supply (Direct Buy)
                </h3>
                <div className="border border-border rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="text-xs font-semibold text-muted-foreground">
                          Component
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right w-44">
                          Cost per Tower (€/tower)
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right w-44">
                          Total Project Cost (€)
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {["steel", "flanges", "doorframes", "internals", "extra"].map((category) => {
                        const items = selectedRfq.consolidatedBOM?.filter(
                          (i: any) => i.type === category,
                        );
                        if (!items || items.length === 0) return null;

                        const titleMap: Record<string, string> = {
                          steel: "Steel",
                          flanges: "Flanges",
                          doorframes: "Door Frames",
                          internals: "Internals",
                          extra: "Additional Items",
                        };

                        const categoryAllocation =
                          category === "steel"
                            ? { supplier: selectedRfq.steelProvider || "ArcelorMittal", contract: selectedRfq.steelContract || "CTR-2024-899-AM" }
                            : category === "flanges"
                            ? { supplier: selectedRfq.flangesProvider || "Iraeta Energy Equipment Co., Ltd", contract: selectedRfq.flangesContract || "e399fcb5-4f54-4509-9560-840d97618b9f" }
                            : category === "doorframes"
                            ? { supplier: selectedRfq.doorFramesProvider || "Mock Door Frames Supplier", contract: selectedRfq.doorFramesContract || "b1e042ab-585e-490f-b7e4-86c2fbd59b86" }
                            : category === "internals"
                            ? { supplier: selectedRfq.internalsProvider || "Lynxeo", contract: selectedRfq.internalsContract || "CTR-2027-LYNXEO-01" }
                            : null;

                        return (
                          <Fragment key={category}>
                            <TableRow className="bg-muted/30">
                              <TableCell
                                colSpan={3}
                                className="py-1.5 px-4 text-xs font-semibold text-primary uppercase tracking-wider"
                              >
                                <div className="flex items-center justify-between">
                                  <span>{titleMap[category]}</span>
                                  {category === "internals" && selectedRfq.internalsContracts && selectedRfq.internalsContracts.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-1.5 font-normal text-[10px] normal-case">
                                      {selectedRfq.internalsContracts.map((c, i) => (
                                        <span key={i} className="text-muted-foreground bg-background/60 px-1.5 py-0.5 rounded border border-border/50">
                                          <span className="text-primary font-semibold mr-1">{c.packageCategory || `Pkg #${i + 1}`}:</span>
                                          <strong className="text-foreground mr-1">{c.supplierName}</strong>
                                          <span className="font-mono text-primary font-semibold">({c.contractId})</span>
                                        </span>
                                      ))}
                                    </div>
                                  ) : categoryAllocation ? (
                                    <div className="flex items-center gap-2 font-normal text-[11px] normal-case">
                                      <span className="text-muted-foreground">Supplier: <strong className="text-foreground font-medium">{categoryAllocation.supplier}</strong></span>
                                      <span className="text-muted-foreground">·</span>
                                      <span className="text-muted-foreground">Contract: <strong className="text-primary font-mono">{categoryAllocation.contract}</strong></span>
                                    </div>
                                  ) : null}
                                </div>
                              </TableCell>
                            </TableRow>
                            {items.map((item: any) => {
                              let displayUnitPrice = Number(item.unitPrice || 0);
                              let isLive = false;

                              // If RFQ is pending and item is steel/flanges, fetch live price from contract
                              if (
                                selectedRfq.status === "Pendiente" &&
                                (category === "steel" || category === "flanges")
                              ) {
                                const liveContract = steelContractsDB?.find(
                                  (c) => c.id === selectedRfq.steelContract,
                                );
                                if (liveContract && item.name) {
                                  if (item.name === "Base Price" && liveContract.currencies?.[0]) {
                                    displayUnitPrice = Number(
                                      liveContract.currencies[0].basePrice || 0,
                                    );
                                    isLive = true;
                                  } else if (item.name.startsWith("Surcharge: ")) {
                                    const surchargeType = item.name.replace("Surcharge: ", "");
                                    const liveSurcharge = liveContract.surcharges?.find(
                                      (s) => s.type === surchargeType,
                                    );
                                    if (liveSurcharge) {
                                      displayUnitPrice = Number(liveSurcharge.amount || 0);
                                      isLive = true;
                                    }
                                  }
                                }
                              }

                              const isFlange = category === "flanges";
                              const cur = isFlange ? (selectedRfq.flangeCurrency || item.currency || "EUR") : (item.currency || "EUR");
                              const fx = isFlange && cur !== "EUR" ? (Number(selectedRfq.flangeExchangeRate) || (cur === "USD" ? 1.08 : cur === "RMB" ? 7.82 : 1.0)) : 1.0;
                              const unitPriceEur = cur !== "EUR" ? (displayUnitPrice / fx) : displayUnitPrice;
                              const totalEur = unitPriceEur * (selectedRfq.qty || 1);

                              return (
                                <TableRow
                                  key={item.id}
                                  className="hover:bg-transparent border-b border-border/50"
                                >
                                  <TableCell className="text-xs font-medium text-foreground">
                                    {item.name}
                                  </TableCell>
                                  <TableCell className="text-xs font-medium text-foreground text-right">
                                    {isLive && (
                                      <Activity
                                        className="inline-block w-3 h-3 text-emerald-400 mr-1"
                                        title="Live Contract Price"
                                      />
                                    )}
                                    {cur !== "EUR" ? (
                                      <div className="flex flex-col items-end">
                                        <span className="font-mono font-semibold">
                                          € {unitPriceEur.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                        <span className="text-[10px] text-muted-foreground font-mono">
                                          {getCurrencySymbol(cur)} {displayUnitPrice.toLocaleString()} (FX: {fx})
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="font-mono">
                                        {displayUnitPrice ? `€ ${displayUnitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "-"}
                                      </span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-xs font-semibold text-foreground text-right font-mono">
                                    € {totalEur.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </Fragment>
                        );
                      })}
                      {!selectedRfq.consolidatedBOM?.length && (
                        <TableRow className="hover:bg-transparent border-b border-border/50">
                          <TableCell
                            colSpan={3}
                            className="text-xs text-muted-foreground text-center"
                          >
                            Legacy BOM without dynamic breakdown
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Supply Chain Details */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-border/50 pb-2">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <span>{t("conversion.detail.supplyChain")}</span>
                  </h3>
                  <Badge variant="outline" className="text-[10px] text-muted-foreground font-normal">
                    Allocated Supply Chain Contracts
                  </Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Steel */}
                  <div className="p-3 rounded-lg border border-border bg-card/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-primary uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-primary" /> Steel Allocation
                      </span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {selectedRfq.steel ? `${selectedRfq.steel.toLocaleString()} t` : "Demand"}
                      </Badge>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div>
                        <span className="text-[10px] text-muted-foreground block">Supplier</span>
                        <div className="font-medium text-foreground bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                          {selectedRfq.steelProvider || "ArcelorMittal"}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">Contract</span>
                        <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                          {selectedRfq.steelContract || "CTR-2024-899-AM"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Flanges */}
                  <div className="p-3 rounded-lg border border-border bg-card/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-primary uppercase tracking-wider flex items-center gap-1.5">
                        <CircleDot className="h-3.5 w-3.5 text-primary" /> Flanges Allocation
                      </span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {selectedRfq.flanges ? `${selectedRfq.flanges} sets` : "Demand"}
                      </Badge>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div>
                        <span className="text-[10px] text-muted-foreground block">Supplier</span>
                        <div className="font-medium text-foreground bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                          {selectedRfq.flangesProvider || "Iraeta Energy Equipment Co., Ltd"}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">Contract</span>
                        <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                          {selectedRfq.flangesContract || "e399fcb5-4f54-4509-9560-840d97618b9f"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Door Frames */}
                  <div className="p-3 rounded-lg border border-border bg-card/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-primary uppercase tracking-wider flex items-center gap-1.5">
                        <DoorClosed className="h-3.5 w-3.5 text-primary" /> Door Frames Allocation
                      </span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {selectedRfq.qty ? `${selectedRfq.qty} frames` : "Demand"}
                      </Badge>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div>
                        <span className="text-[10px] text-muted-foreground block">Supplier</span>
                        <div className="font-medium text-foreground bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                          {selectedRfq.doorFramesProvider || "Mock Door Frames Supplier"}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] text-muted-foreground block">Contract</span>
                        <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                          {selectedRfq.doorFramesContract || "b1e042ab-585e-490f-b7e4-86c2fbd59b86"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Internals */}
                  <div className="p-3 rounded-lg border border-border bg-card/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-primary uppercase tracking-wider flex items-center gap-1.5">
                        <Boxes className="h-3.5 w-3.5 text-primary" /> Internals Allocation
                      </span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {selectedRfq.internalsContracts && selectedRfq.internalsContracts.length > 0
                          ? `${selectedRfq.internalsContracts.length} ${selectedRfq.internalsContracts.length === 1 ? "Contract" : "Contracts"}`
                          : selectedRfq.qty
                            ? `${selectedRfq.qty} sets`
                            : "Demand"}
                      </Badge>
                    </div>
                    {selectedRfq.internalsContracts && selectedRfq.internalsContracts.length > 0 ? (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {selectedRfq.internalsContracts.map((alloc, idx) => (
                          <div
                            key={alloc.id || idx}
                            className="p-2 rounded bg-background/80 border border-border/60 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-semibold uppercase text-primary tracking-wide">
                                {alloc.packageCategory || `Package #${idx + 1}`}
                              </span>
                              <span className="font-mono text-[11px] text-primary font-semibold">
                                {alloc.contractId || "SPOT"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-muted-foreground">Supplier:</span>
                              <span className="font-medium text-foreground">{alloc.supplierName || "—"}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Supplier</span>
                          <div className="font-medium text-foreground bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                            {selectedRfq.internalsProvider || "Lynxeo"}
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground block">Contract</span>
                          <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50">
                            {selectedRfq.internalsContract || "CTR-2027-LYNXEO-01"}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Dynamic Conversion Breakdown */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-border/50 pb-2 text-foreground">
                  Conversion Operations Cost Breakdown
                </h3>
                <div className="border border-border rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="text-xs font-semibold text-muted-foreground">
                          Operation / Work Package
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right w-44">
                          Cost per Tower (€/tower)
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right w-44">
                          Total Project Cost (€)
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedRfq.conversionItems?.length ? (
                        (() => {
                          const groups: Record<string, any[]> = {};
                          selectedRfq.conversionItems.forEach((item: any) => {
                            const parts = item.name.split(": ");
                            const category = parts.length > 1 ? parts[0] : "Others";
                            const cleanName =
                              parts.length > 1 ? parts.slice(1).join(": ") : item.name;
                            if (!groups[category]) groups[category] = [];
                            groups[category].push({ ...item, cleanName });
                          });

                          return (
                            <>
                              {Object.entries(groups).map(([category, items]) => (
                                <Fragment key={category}>
                                  <TableRow className="bg-muted/30">
                                    <TableCell
                                      colSpan={3}
                                      className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider"
                                    >
                                      {category}
                                    </TableCell>
                                  </TableRow>
                                  {items.map((item) => (
                                    <TableRow
                                      key={item.id}
                                      className="hover:bg-transparent border-b border-border/50"
                                    >
                                      <TableCell className="text-xs font-medium text-foreground">
                                        {item.cleanName}
                                      </TableCell>
                                      <TableCell className="text-right font-mono text-xs font-semibold">
                                        {item.cost ? (
                                          `€ ${Number(item.cost).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                        ) : (
                                          <span className="text-muted-foreground italic font-normal text-[11px]">
                                            Pending
                                          </span>
                                        )}
                                      </TableCell>
                                      <TableCell className="text-right font-mono text-xs font-bold text-foreground">
                                        {item.cost
                                          ? `€ ${(Number(item.cost) * (selectedRfq.qty || 1)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                          : "-"}
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </Fragment>
                              ))}
                              {(() => {
                                const sumCost = selectedRfq.conversionItems.reduce(
                                  (acc, cur) => acc + (Number(cur.cost) || 0),
                                  0,
                                );
                                const totalProject = sumCost * (selectedRfq.qty || 1);
                                return (
                                  <TableRow className="bg-muted/60 font-bold border-t border-border">
                                    <TableCell className="text-xs text-foreground uppercase tracking-wider">
                                      Total Conversion Operations
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs text-primary">
                                      € {sumCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / WTG
                                    </TableCell>
                                    <TableCell className="text-right font-mono text-xs text-primary">
                                      € {totalProject.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </TableCell>
                                  </TableRow>
                                );
                              })()}
                            </>
                          );
                        })()
                      ) : (
                        <TableRow className="hover:bg-transparent border-b border-border/50">
                          <TableCell
                            colSpan={3}
                            className="text-xs text-muted-foreground text-center"
                          >
                            Legacy breakdown without dynamic items
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* AUDIT LOGS TIMELINE */}
              <div className="mt-8">
                <h3 className="text-sm font-semibold mb-4 text-foreground">
                  Activity Timeline
                </h3>
                <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-border before:to-transparent">
                  {auditLogs.map((log: any) => (
                    <div
                      key={log.id}
                      className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active"
                    >
                      <div className="flex items-center justify-center w-10 h-10 rounded-full border border-border bg-background shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10">
                        <Activity className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-xl border border-border bg-muted/30 shadow-sm">
                        <div className="flex items-center justify-between mb-1">
                          <div className="font-bold text-sm text-foreground">{log.action}</div>
                          <div className="text-xs text-muted-foreground font-medium">
                            {new Date(log.timestamp).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-xs text-foreground/80 mb-2">{log.newValue}</div>
                        <div className="text-xs text-muted-foreground italic">
                          "{log.justification}" — {log.userName}
                        </div>
                      </div>
                    </div>
                  ))}
                  {auditLogs.length === 0 && (
                    <div className="text-sm text-muted-foreground text-center py-4">
                      No activity logged for this RFQ yet.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <SheetFooter className="mt-8 border-t border-border pt-4 flex gap-2 justify-between">
              <div>
                {selectedRfq.status === "Pendiente" && (
                  <div className="flex items-center gap-2">
                    <Button
                      onClick={() => {
                        setPortalGrossSteel(selectedRfq.grossSteel || Math.round((selectedRfq.steel || 0) * 1.03));
                        setPortalFlangeCurrency(selectedRfq.flangeCurrency || "EUR");
                        setPortalFlangeFxRate(selectedRfq.flangeExchangeRate || (selectedRfq.flangeCurrency === "USD" ? 1.08 : selectedRfq.flangeCurrency === "RMB" ? 7.82 : 1.0));
                        setIsSimulatingPortal(true);
                      }}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-xs h-9 px-4 rounded-lg flex items-center gap-2"
                    >
                      <Activity className="h-4 w-4" />
                      Simulate Supplier Portal
                    </Button>
                    <Button
                      onClick={() => setIsSendingEmail(true)}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-9 px-4 rounded-lg flex items-center gap-2"
                    >
                      <Mail className="h-4 w-4" />
                      Send Magic Link Email
                    </Button>
                  </div>
                )}
                {selectedRfq.status === "En Revisión" && (
                  <Button
                    onClick={async () => {
                      await updateRfqStatus({
                        data: { rfqId: selectedRfq.id, status: "Cotizado" },
                      });
                      setRfqs((prev) =>
                        prev.map((r) =>
                          r.id === selectedRfq.id ? { ...r, status: "Cotizado" } : r,
                        ),
                      );
                      setSelectedRfq({ ...selectedRfq, status: "Cotizado" });
                    }}
                    className="bg-orange-500 hover:bg-orange-600 text-white text-xs h-9 px-4 rounded-lg flex items-center gap-2"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve Quote
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setSelectedRfq(null)}
                  className="border-border hover:bg-muted/50 text-foreground text-xs h-9 px-4 rounded-lg"
                >
                  {t("conversion.detail.close")}
                </Button>
              </div>
            </SheetFooter>
          </SheetContent>
        )}
      </Sheet>

      {/* DIALOG SHEET: PORTAL SIMULATOR */}
      <Sheet open={isSimulatingPortal} onOpenChange={setIsSimulatingPortal}>
        <SheetContent className="sm:max-w-xl w-[90vw] overflow-y-auto bg-background border-border text-foreground z-[100]">
          <SheetHeader className="mb-6 border-b border-border pb-4">
            <SheetTitle className="text-foreground">Supplier Portal (Simulator)</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              You are simulating the view the tower manufacturer sees when opening the link sent by Nordex.
            </SheetDescription>
          </SheetHeader>
          {selectedRfq && (
            <div className="space-y-4">
              {/* Technical Specifications & Steel Demand */}
              <div className="p-4 bg-muted/30 rounded-xl border border-border space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Technical Specifications & Steel Demand
                </h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Turbines (WTG)</span>
                    <span className="font-semibold text-sm">{selectedRfq.qty}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Tower Model</span>
                    <span className="font-semibold text-sm">{selectedRfq.model || "-"}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-muted-foreground">Net Weight (NX Theoretical)</span>
                    <span className="font-mono font-bold">{selectedRfq.steel ? `${selectedRfq.steel.toLocaleString()} t` : "-"}</span>
                  </div>

                  <div className="p-3 bg-background rounded-lg border border-border space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <label className="font-semibold text-foreground flex items-center gap-1.5">
                        <span>Gross Weight (input by TM)</span>
                        {(() => {
                          const net = selectedRfq.steel || 0;
                          const scrap = net > 0 ? (((portalGrossSteel - net) / net) * 100).toFixed(1) : "0.0";
                          return (
                            <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded font-mono font-medium">
                              {Number(scrap) >= 0 ? `+${scrap}%` : `${scrap}%`} scrap
                            </span>
                          );
                        })()}
                      </label>
                    </div>
                    <div className="relative flex items-center">
                      <Input
                        type="number"
                        required
                        value={portalGrossSteel || ""}
                        onChange={(e) => setPortalGrossSteel(Number(e.target.value))}
                        placeholder="e.g. 1050"
                        className="h-8 text-xs font-mono font-bold pr-7 bg-muted/20"
                      />
                      <span className="absolute right-2 text-xs text-muted-foreground font-medium pointer-events-none">t</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-tight">
                      Gross steel required including cutting, beveling & process scrap (default +5%).
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-border/60 space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
                      Flanges Contract Currency
                    </span>
                    <select
                      value={portalFlangeCurrency}
                      onChange={(e) => {
                        const newCur = e.target.value;
                        setPortalFlangeCurrency(newCur);
                        if (newCur === "EUR") setPortalFlangeFxRate(1.0);
                        else if (newCur === "USD" && portalFlangeFxRate === 1.0) setPortalFlangeFxRate(1.08);
                        else if (newCur === "RMB" && portalFlangeFxRate === 1.0) setPortalFlangeFxRate(7.82);
                      }}
                      className="h-7 text-xs bg-background border border-border rounded px-2 font-semibold text-foreground focus:ring-1 focus:ring-primary shadow-xs"
                    >
                      <option value="EUR">EUR (€)</option>
                      <option value="USD">USD ($)</option>
                      <option value="RMB">RMB (¥)</option>
                    </select>
                  </div>

                  {portalFlangeCurrency !== "EUR" ? (
                    <div className="p-3 bg-background rounded-lg border border-border space-y-1.5">
                      <div className="flex justify-between items-center text-xs">
                        <label className="font-semibold text-foreground flex items-center gap-1.5">
                          <span>Exchange Rate (Key-in by TM)</span>
                          <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.5 rounded font-mono font-medium">
                            EUR / {portalFlangeCurrency}
                          </span>
                        </label>
                      </div>
                      <div className="relative flex items-center">
                        <Input
                          type="number"
                          step="0.0001"
                          required
                          value={portalFlangeFxRate || ""}
                          onChange={(e) => setPortalFlangeFxRate(Number(e.target.value))}
                          placeholder={portalFlangeCurrency === "USD" ? "1.0800" : "7.8200"}
                          className="h-8 text-xs font-mono font-bold pr-16 bg-muted/20"
                        />
                        <span className="absolute right-2 text-xs text-muted-foreground font-medium pointer-events-none">
                          {portalFlangeCurrency}/€
                        </span>
                      </div>
                      <p className="text-[10px] text-muted-foreground leading-tight">
                        Key in the exchange rate applied to convert flange contract costs into your EUR quote.
                      </p>
                    </div>
                  ) : (
                    <p className="text-[10.5px] text-muted-foreground">
                      Contract denominated in EUR. No foreign exchange conversion required (1.00).
                    </p>
                  )}
                </div>
              </div>

              {/* Conversion Cost Items */}
              <div className="p-4 bg-muted/50 rounded-xl border border-border">
                <div className="flex justify-between items-center mb-3">
                  <div>
                    <h3 className="text-sm font-semibold">
                      Complete Quote for {selectedRfq.project}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Enter your unit costs per tower (€/tower) for each operation.
                    </p>
                  </div>
                  <Badge variant="outline" className="font-mono text-xs">
                    {selectedRfq.qty} Towers (WTG)
                  </Badge>
                </div>

                <div className="border border-border rounded-lg overflow-hidden bg-background">
                  <Table>
                    <TableHeader className="bg-muted/40">
                      <TableRow className="h-8">
                        <TableHead className="text-xs">Operation / Process</TableHead>
                        <TableHead className="text-xs text-right w-36">Coste/Torre (€)</TableHead>
                        <TableHead className="text-xs text-right w-36">Total Proyecto (€)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedRfq.conversionItems?.map((item) => {
                        const unitCost = Number(portalInputs[item.id]) || 0;
                        const itemTotal = unitCost * (selectedRfq.qty || 1);
                        return (
                          <TableRow key={item.id} className="h-8">
                            <TableCell className="text-xs py-1 font-medium">{item.name}</TableCell>
                            <TableCell className="text-right py-1">
                              <Input
                                type="number"
                                placeholder="0.00"
                                className="w-28 h-7 text-xs text-right font-mono ml-auto"
                                value={portalInputs[item.id] || ""}
                                onChange={(e) =>
                                  setPortalInputs({ ...portalInputs, [item.id]: Number(e.target.value) })
                                }
                              />
                            </TableCell>
                            <TableCell className="text-right py-1 font-mono text-xs text-muted-foreground font-medium">
                              € {itemTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}
          <SheetFooter className="mt-8">
            <Button variant="outline" onClick={() => setIsSimulatingPortal(false)}>
              Cancelar
            </Button>
            <Button
              onClick={async () => {
                if (selectedRfq) {
                  // Validate that all fields have been filled
                  const allFilled = selectedRfq.conversionItems?.every(
                    (item) =>
                      portalInputs[item.id] !== undefined &&
                      portalInputs[item.id] !== null &&
                      portalInputs[item.id] !== "",
                  );
                  if (!allFilled) {
                    alert(
                      "Please fill all quote fields with valid values before submitting.",
                    );
                    return;
                  }

                  // Build updated conversion items with portal inputs
                  const updatedItems = selectedRfq.conversionItems?.map((item) => ({
                    ...item,
                    cost: portalInputs[item.id] || 0,
                  }));

                  // Persist to DB
                  try {
                    await submitRfqPortalQuote({
                      data: {
                        rfqId: selectedRfq.id,
                        grossSteelTonnage: portalGrossSteel,
                        flangeCurrency: portalFlangeCurrency,
                        flangeExchangeRate: portalFlangeFxRate,
                        conversionItems: (updatedItems || []).map((item) => ({
                          id: item.id,
                          cost: item.cost || 0,
                        })),
                      },
                    });
                  } catch (err) {
                    console.error("Failed to submit portal quote:", err);
                  }

                  // Update local state
                  const calculatedScrap =
                    selectedRfq.steel && selectedRfq.steel > 0
                      ? Number((((portalGrossSteel - selectedRfq.steel) / selectedRfq.steel) * 100).toFixed(1))
                      : 5.0;

                  setRfqs(
                    rfqs.map((r) =>
                      r.id === selectedRfq.id
                        ? {
                          ...r,
                          grossSteel: portalGrossSteel,
                          scrapRate: calculatedScrap,
                          flangeCurrency: portalFlangeCurrency,
                          flangeExchangeRate: portalFlangeFxRate,
                          status: "En Revisión",
                          capable: true,
                          conversionItems: updatedItems,
                        }
                        : r,
                    ),
                  );
                  setIsSimulatingPortal(false);
                  setSelectedRfq(null);
                  setPortalInputs({});
                }
              }}
            >
              Submit Quote to Nordex
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* DIALOG: SEND EMAIL MAGIC LINK */}
      <Dialog open={isSendingEmail} onOpenChange={setIsSendingEmail}>
        <DialogContent className="sm:max-w-md bg-background border-border text-foreground z-[200]">
          <DialogHeader>
            <DialogTitle>Send Magic Link to {selectedRfq?.manufacturerName}</DialogTitle>
            <DialogDescription>
              An email will be sent to the supplier with a secure and unique link so that
              cotice el RFQ <strong>{selectedRfq?.id}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Supplier Email Address
              </label>
              <Input
                type="email"
                placeholder="sales@supplier.com"
                value={emailSupplier}
                onChange={(e) => setEmailSupplier(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Link Validity (Days)
              </label>
              <Input
                type="number"
                min="1"
                value={emailDeadline}
                onChange={(e) => setEmailDeadline(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsSendingEmail(false)}>
              Cancelar
            </Button>
            <Button
              onClick={async () => {
                if (!selectedRfq || !emailSupplier) return;
                setIsEmailing(true);
                try {
                  const res = await generateRfqToken({
                    data: {
                      rfqId: selectedRfq.id,
                      email: emailSupplier,
                      deadlineDays: Number(emailDeadline) || 14,
                      origin: window.location.origin,
                    },
                  });
                  if (res?.previewUrl) {
                    console.log("Magic Link preview:", res.previewUrl);
                    alert(
                      "Simulated email sent successfully!\nCheck console (or F12) for Ethereal Preview URL.\nURL: " +
                      res.previewUrl,
                    );
                  } else {
                    alert("Sent successfully!");
                  }
                  setIsSendingEmail(false);
                  setEmailSupplier("");
                } catch (e: any) {
                  alert("Error al enviar: " + e.message);
                } finally {
                  setIsEmailing(false);
                }
              }}
              disabled={!emailSupplier || isEmailing}
            >
              {isEmailing ? "Enviando..." : "Enviar Correo Seguro"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG SHEET: COMPARISON TCO */}
      <Sheet open={isComparingRfqs} onOpenChange={setIsComparingRfqs}>
        <SheetContent className="sm:max-w-[90vw] w-[95vw] overflow-y-auto bg-background border-border text-foreground z-[100]">
          <SheetHeader className="mb-6 border-b border-border pb-4">
            <SheetTitle className="text-foreground flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-blue-400" />
              Comparativa de Ofertas (TCO)
            </SheetTitle>
            <SheetDescription className="text-muted-foreground">
              Compara cotizaciones recibidas lado a lado para un mismo proyecto y adjudica al mejor
              bidder. Lowest prices are highlighted in green and highest in red.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-6">
            <div className="w-1/3 space-y-1.5">
              <label className="text-xs text-muted-foreground">
                Seleccionar Proyecto a Comparar
              </label>
              <select
                value={compareSelectedProject}
                onChange={(e) => setCompareSelectedProject(e.target.value)}
                className="w-full h-9 bg-muted/50 rounded-md border border-border text-foreground px-2 focus:ring-primary"
              >
                <option value="">-- Selecciona un Proyecto --</option>
                {projectsDB.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {compareSelectedProject &&
              (() => {
                let projectRfqs = rfqs.filter(
                  (r) => r.project === compareSelectedProject && r.status === "Cotizado",
                );

                // MOCK DATA INJECTION FOR SPLIT AWARD TESTING
                if (projectRfqs.length < 2) {
                  if (mockRfqs && mockRfqs.length > 0) {
                    projectRfqs = mockRfqs.filter((r) => r.status === "Cotizado");
                  } else {
                    const proj = projectsDB.find((p) => p.name === compareSelectedProject);
                    const projectTotalQty = proj?.qty || 18; // Use project's real qty or fallback to 18 for mock

                    const dummyBOM: RfqItem[] = [
                      {
                        id: "1",
                        name: "Tower Steel S355",
                        type: "steel",
                        qty: 250,
                        unitPrice: 1200,
                        totalPrice: 300000,
                        currency: "EUR",
                      },
                      {
                        id: "2",
                        name: "Flange Set",
                        type: "flanges",
                        qty: 4,
                        unitPrice: 8500,
                        totalPrice: 34000,
                        currency: "EUR",
                      },
                      {
                        id: "3",
                        name: "Internals Set",
                        type: "internals",
                        qty: 1,
                        unitPrice: 15000,
                        totalPrice: 15000,
                        currency: "EUR",
                      },
                      {
                        id: "4",
                        name: "Doorframe",
                        type: "doorframes",
                        qty: 1,
                        unitPrice: 3500,
                        totalPrice: 3500,
                        currency: "EUR",
                      },
                    ];
                    const newMocks: Rfq[] = [
                      {
                        id: "MOCK-1",
                        project: compareSelectedProject,
                        manufacturer: "GRI (Mock)",
                        status: "Cotizado",
                        capable: true,
                        date: "2026-08-20",
                        qty: projectTotalQty,
                        consolidatedBOM: dummyBOM,
                        conversionItems: BASE_CONVERSION_ITEMS.map((item, i) => ({
                          id: `m1-${i}`,
                          name: item,
                          cost: Math.floor(Math.random() * (3500 - 800) + 800),
                        })),
                      },
                      {
                        id: "MOCK-2",
                        project: compareSelectedProject,
                        manufacturer: "Windar (Mock)",
                        status: "Cotizado",
                        capable: true,
                        date: "2026-08-20",
                        qty: projectTotalQty,
                        consolidatedBOM: dummyBOM,
                        conversionItems: BASE_CONVERSION_ITEMS.map((item, i) => ({
                          id: `m2-${i}`,
                          name: item,
                          cost: Math.floor(Math.random() * (3500 - 800) + 800),
                        })),
                      },
                      {
                        id: "MOCK-3",
                        project: compareSelectedProject,
                        manufacturer: "CS Wind (Mock)",
                        status: "Cotizado",
                        capable: true,
                        date: "2026-08-20",
                        qty: projectTotalQty,
                        consolidatedBOM: dummyBOM,
                        conversionItems: BASE_CONVERSION_ITEMS.map((item, i) => ({
                          id: `m3-${i}`,
                          name: item,
                          cost: Math.floor(Math.random() * (3500 - 800) + 800),
                        })),
                      },
                    ];
                    // Due to rendering phase, we can't set state directly here without causing a warning,
                    // but React 18 handles it okay in concurrent. Better to queue it via setTimeout or useEffect.
                    // For the sake of the mock test, we'll assign it immediately and set state asynchronously.
                    projectRfqs = newMocks;
                    setTimeout(() => {
                      setMockRfqs(newMocks);
                    }, 0);
                  }
                }

                if (projectRfqs.length === 0)
                  return (
                    <div className="text-sm text-muted-foreground">
                      No quoted RFQs for this project. (Or allocation was already
                      completed)
                    </div>
                  );

                // Calculate raw materials total
                const rawMaterialsTotal = projectRfqs.map((r) => {
                  const totalSteel =
                    r.consolidatedBOM
                      ?.filter((i) => i.type === "steel")
                      .reduce((acc, curr) => acc + (curr.totalPrice || 0), 0) || 0;
                  const totalFlanges =
                    r.consolidatedBOM
                      ?.filter((i) => i.type === "flanges")
                      .reduce((acc, curr) => acc + (curr.totalPrice || 0), 0) || 0;
                  const totalInternals =
                    r.consolidatedBOM
                      ?.filter((i) => i.type === "internals")
                      .reduce((acc, curr) => acc + (curr.totalPrice || 0), 0) || 0;
                  const totalDoorFrames =
                    r.consolidatedBOM
                      ?.filter((i) => i.type === "doorframes")
                      .reduce((acc, curr) => acc + (curr.totalPrice || 0), 0) || 0;
                  return totalSteel + totalFlanges + totalInternals + totalDoorFrames;
                });

                const conversionItemsKeys = BASE_CONVERSION_ITEMS;

                const getMinMax = (values: number[]) => {
                  const min = Math.min(...values);
                  const max = Math.max(...values);
                  return { min, max };
                };

                return (
                  <div className="border border-border rounded-xl overflow-hidden">
                    <Table>
                      <TableHeader className="bg-muted/50 sticky top-0 z-10 shadow-sm">
                        <TableRow className="border-b border-border hover:bg-transparent">
                          <TableHead className="w-1/4 text-xs font-semibold text-muted-foreground bg-muted/50">
                            Concepto
                          </TableHead>
                          {projectRfqs.map((r, i) => {
                            const rawTotal = rawMaterialsTotal[i];
                            const convTotal =
                              r.conversionItems?.reduce((acc, curr) => acc + (curr.cost || 0), 0) ||
                              0;
                            const tco = rawTotal + convTotal;

                            // Check if this manufacturer is the winner overall to show a badge
                            const allTcos = projectRfqs.map((r2, i2) => {
                              const rT = rawMaterialsTotal[i2];
                              const cT =
                                r2.conversionItems?.reduce(
                                  (acc, curr) => acc + (curr.cost || 0),
                                  0,
                                ) || 0;
                              return rT + cT;
                            });
                            const isOverallWinner = tco === Math.min(...allTcos);

                            return (
                              <TableHead
                                key={r.id}
                                className="text-xs font-semibold text-foreground text-right border-l border-border/50 bg-muted/50 py-4"
                              >
                                <div className="flex flex-col items-end">
                                  <span className="text-[15px] font-bold text-foreground">
                                    {r.manufacturer}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground uppercase tracking-widest mt-1">
                                    {r.id}
                                  </span>
                                  {isOverallWinner && (
                                    <Badge
                                      variant="outline"
                                      className="mt-2 bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]"
                                    >
                                      ★ Most Economical
                                    </Badge>
                                  )}
                                </div>
                              </TableHead>
                            );
                          })}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <TableRow className="bg-primary/5">
                          <TableCell
                            colSpan={projectRfqs.length + 1}
                            className="py-2 px-4 text-xs font-bold text-primary uppercase tracking-wider border-y border-primary/10"
                          >
                            Materias Primas (Negociadas por Nordex)
                          </TableCell>
                        </TableRow>
                        <TableRow className="border-b border-border/50 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground">
                            Subtotal Materias Primas
                          </TableCell>
                          {rawMaterialsTotal.map((val, idx) => (
                            <TableCell
                              key={idx}
                              className="text-xs font-medium text-foreground text-right border-l border-border/50 bg-muted/10"
                            >
                              € {val.toLocaleString()}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* Conversión y Logística */}
                        <TableRow className="bg-primary/5">
                          <TableCell
                            colSpan={projectRfqs.length + 1}
                            className="py-2 px-4 text-xs font-bold text-primary uppercase tracking-wider border-y border-primary/10"
                          >
                            Quoted Conversion & Logistics
                          </TableCell>
                        </TableRow>

                        {(() => {
                          const CATEGORIES = [
                            {
                              name: "Materiales Secundarios",
                              keys: [
                                "Material: Ventilation Frame",
                                "Material: Oil Platform",
                                "Material: Bushings & Brackets",
                                "Material: Welding Consumables",
                                "Material: Painting",
                              ],
                            },
                            {
                              name: "Labor (Cutting & Preparation)",
                              keys: [
                                "Labour: Cutting & Bevelling",
                                "Labour: Rolling",
                                "Labour: Blasting",
                                "Labour: Specialized Cleaning (NC 112)",
                                "Labour: Painting",
                              ],
                            },
                            {
                              name: "Soldadura (Welding)",
                              keys: [
                                "Welding: Longitudinal",
                                "Welding: Circumferential (Inside)",
                                "Welding: Circumferential (Outside)",
                                "Welding: Bushing TIG Dressing",
                              ],
                            },
                            {
                              name: "Ensamblaje (Assembly)",
                              keys: [
                                "Assembly: Can & Flange",
                                "Assembly: Bushings",
                                "Assembly: Door Frame",
                                "Assembly: Ventilation Frame",
                                "Assembly: Oil Platform",
                                "Assembly: Tower Internals",
                              ],
                            },
                            {
                              name: "Quality & Logistics",
                              keys: [
                                "QC: Measurement & Final Inspection",
                                "Logistics: Transport Tools Mounting",
                                "Logistics: Factory to Wind Farm Freight",
                              ],
                            },
                            {
                              name: "Gastos Generales",
                              keys: ["Overhead: Financial Costs", "Overhead: Mark-up & Profit"],
                            },
                          ];

                          return CATEGORIES.map((cat, catIdx) => {
                            // Subtotal tracker per manufacturer for this category
                            const catSubtotals = new Array(projectRfqs.length).fill(0);

                            return (
                              <Fragment key={cat.name}>
                                {/* Category Header */}
                                <TableRow className="bg-muted/20">
                                  <TableCell
                                    colSpan={projectRfqs.length + 1}
                                    className="py-1.5 px-6 text-[11px] font-bold text-muted-foreground uppercase tracking-wider"
                                  >
                                    {cat.name}
                                  </TableCell>
                                </TableRow>

                                {/* Category Items */}
                                {cat.keys.map((key) => {
                                  const rowValues = projectRfqs.map((r) => {
                                    const item = r.conversionItems?.find((i) => i.name === key);
                                    return item?.cost || 0;
                                  });

                                  // Accumulate subtotals
                                  rowValues.forEach((v, i) => {
                                    catSubtotals[i] += v;
                                  });

                                  const { min, max } = getMinMax(rowValues);
                                  const allSame = min === max;

                                  return (
                                    <TableRow
                                      key={key}
                                      className="border-b border-border/30 hover:bg-white/[0.02]"
                                    >
                                      <TableCell className="text-[12.5px] font-medium text-muted-foreground/90 pl-8">
                                        {key}
                                      </TableCell>
                                      {rowValues.map((val, idx) => {
                                        let colorContent = (
                                          <span className="text-foreground">
                                            € {val.toLocaleString()}
                                          </span>
                                        );
                                        let subText = null;

                                        if (!allSame && val === min && val > 0) {
                                          colorContent = (
                                            <span className="inline-flex items-center bg-emerald-500/15 text-emerald-400 font-bold px-2 py-0.5 rounded-md ring-1 ring-emerald-500/30">
                                              <ArrowUpRight className="inline h-3 w-3 mr-1 rotate-90 opacity-70" />
                                              € {val.toLocaleString()}
                                            </span>
                                          );
                                        } else if (!allSame && val === max && val > 0) {
                                          colorContent = (
                                            <span className="text-red-400 font-bold">
                                              € {val.toLocaleString()}
                                            </span>
                                          );
                                          const diff = val - min;
                                          const pct = Math.round((diff / min) * 100);
                                          subText = (
                                            <div className="text-[10.5px] text-red-400/80 mt-1 font-semibold leading-tight">
                                              + € {diff.toLocaleString()} <br />
                                              <span className="opacity-75">(+{pct}%)</span>
                                            </div>
                                          );
                                        } else if (!allSame && val > min) {
                                          colorContent = (
                                            <span className="text-foreground font-medium">
                                              € {val.toLocaleString()}
                                            </span>
                                          );
                                          const diff = val - min;
                                          const pct = Math.round((diff / min) * 100);
                                          subText = (
                                            <div className="text-[10px] text-muted-foreground/70 mt-1 leading-tight">
                                              + € {diff.toLocaleString()} <br />
                                              (+{pct}%)
                                            </div>
                                          );
                                        }

                                        return (
                                          <TableCell
                                            key={idx}
                                            className={`text-xs text-right border-l border-border/30 align-top py-2.5`}
                                          >
                                            <div className="flex flex-col items-end">
                                              {colorContent}
                                              {subText}
                                            </div>
                                          </TableCell>
                                        );
                                      })}
                                    </TableRow>
                                  );
                                })}

                                {/* Category Subtotal */}
                                <TableRow className="border-b-2 border-border/50 bg-muted/10">
                                  <TableCell className="text-xs font-semibold text-foreground text-right">
                                    Subtotal {cat.name}
                                  </TableCell>
                                  {catSubtotals.map((subVal, idx) => (
                                    <TableCell
                                      key={`sub-${idx}`}
                                      className="text-xs font-semibold text-foreground text-right border-l border-border/50 bg-black/10"
                                    >
                                      € {subVal.toLocaleString()}
                                    </TableCell>
                                  ))}
                                </TableRow>
                              </Fragment>
                            );
                          });
                        })()}

                        {/* TCO TOTAL */}
                        <TableRow className="bg-muted/50 border-t border-border">
                          <TableCell className="text-sm font-bold text-foreground py-6 uppercase">
                            TOTAL TCO POR TORRE
                          </TableCell>
                          {projectRfqs.map((r, idx) => {
                            const rawTotal = rawMaterialsTotal[idx];
                            const convTotal =
                              r.conversionItems?.reduce((acc, curr) => acc + (curr.cost || 0), 0) ||
                              0;
                            const tco = rawTotal + convTotal;

                            // Calculate min TCO across all
                            const allTcos = projectRfqs.map((r2, i2) => {
                              const rT = rawMaterialsTotal[i2];
                              const cT =
                                r2.conversionItems?.reduce(
                                  (acc, curr) => acc + (curr.cost || 0),
                                  0,
                                ) || 0;
                              return rT + cT;
                            });
                            const isMin = tco === Math.min(...allTcos);
                            const isMax = tco === Math.max(...allTcos);

                            return (
                              <TableCell
                                key={r.id}
                                className={`text-right border-l border-border/50 p-4 align-top transition-all duration-300 ${isMin ? "bg-emerald-500/10" : ""}`}
                              >
                                <div
                                  className={`text-[19px] font-black mb-4 ${isMin ? "text-emerald-400" : isMax ? "text-red-400" : "text-foreground"}`}
                                >
                                  {isMin && (
                                    <Award className="inline h-5 w-5 mr-1 text-emerald-400" />
                                  )}
                                  € {tco.toLocaleString()}
                                </div>
                                <Button
                                  onClick={() => {
                                    const proj = projectsDB.find(
                                      (p) => p.name === compareSelectedProject,
                                    );
                                    const manufacturerObj = manufacturers.find(
                                      (m) => m.name === r.manufacturer,
                                    );

                                    if (proj) {
                                      const projectTotalQty = proj.qty || 18; // Default to 18 if missing for mock test
                                      const fullRfqsList =
                                        r.id.startsWith("MOCK-") && mockRfqs ? mockRfqs : rfqs;
                                      const alreadyAwardedQty = fullRfqsList
                                        .filter(
                                          (rfq) =>
                                            rfq.project === compareSelectedProject &&
                                            rfq.status === "Adjudicado",
                                        )
                                        .reduce((sum, rfq) => sum + rfq.qty, 0);
                                      const maxAvailable = projectTotalQty - alreadyAwardedQty;

                                      if (maxAvailable <= 0) {
                                        alert(
                                          "This project has already been fully awarded.",
                                        );
                                        return;
                                      }

                                      setSplitAwardTarget({
                                        rfqId: r.id,
                                        projectRfqs,
                                        maxQty: maxAvailable,
                                        projName: proj.name,
                                        manuName: r.manufacturer, // Allow mock manufacturer name fallback
                                      });
                                      setSplitAwardQty(maxAvailable); // Default to awarding the rest
                                      setSplitAwardDialogOpen(true);
                                    }
                                  }}
                                  className={`w-full h-10 shadow-lg font-bold tracking-wide transition-all ${isMin ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25 ring-2 ring-emerald-500/50" : "bg-primary hover:bg-primary/90"}`}
                                >
                                  Award Offer
                                </Button>
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                );
              })()}
          </div>
        </SheetContent>
      </Sheet>

      {/* DIALOG SHEET 3: CREATE NEW RFQ - 1-SCREEN COMPACT SPLIT VIEW */}
      <Sheet open={isCreatingRfq} onOpenChange={setIsCreatingRfq}>
        <SheetContent className="w-[96vw] max-w-[1440px] sm:max-w-[1440px] h-full flex flex-col p-0 overflow-hidden bg-background border-l border-border text-foreground shadow-2xl">
          <SheetHeader className="px-6 py-3 border-b border-border bg-muted/20 flex flex-row items-center justify-between shrink-0 space-y-0">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <FileText className="h-4.5 w-4.5" />
              </div>
              <div>
                <SheetTitle className="text-base font-bold text-foreground">
                  Create & Dispatch RFQs
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  Configure project demand, assign qualified manufacturers, and review BOM items.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <form onSubmit={handleCreateRfq} className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 grid grid-cols-12 divide-x divide-border overflow-hidden">
              {/* LEFT COLUMN: 4 cols (~33%) - PROJECT & CONTRACTS & MANUFACTURERS */}
              <div className="col-span-12 lg:col-span-4 flex flex-col min-h-0 p-4 gap-3.5 bg-muted/10 overflow-y-auto">
                {/* 1. PROJECT DROPDOWN SELECT */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                    <span>Project (Master Schedule)</span>
                    <span className="text-[10px] text-muted-foreground font-normal">Required</span>
                  </label>
                  <select
                    required
                    value={newRfqProjectName}
                    onChange={(e) => setNewRfqProjectName(e.target.value)}
                    className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary shadow-xs"
                  >
                    <option value="">-- Select Project --</option>
                    {projectsDB.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 1.1 TOWER MODEL SELECTOR */}
                {newRfqProjectName && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                      <span>Tower Model</span>
                      <span className="text-[10px] text-primary font-medium">
                        {availableModelsForProject.length > 1
                          ? `${availableModelsForProject.length} models available`
                          : "Single Model"}
                      </span>
                    </label>
                    <select
                      required
                      value={newRfqModel}
                      onChange={(e) => handleModelChange(e.target.value)}
                      className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary shadow-xs font-mono"
                    >
                      {availableModelsForProject.map((tm) => (
                        <option key={tm.model} value={tm.model}>
                          {tm.model}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* 1.2 PARTIAL QUANTITY INPUT */}
                {newRfqProjectName && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-semibold text-foreground">
                        Quantity to Quote (Towers)
                      </label>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        Available: {currentModelMaxQty} {currentModelMaxQty === 1 ? "tower" : "towers"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={1}
                        max={currentModelMaxQty || 999}
                        value={newRfqQty}
                        onChange={(e) => handleQtyChange(Math.max(1, parseInt(e.target.value) || 1))}
                        className="h-8 text-xs font-mono font-semibold"
                        required
                      />
                      {newRfqQty < currentModelMaxQty && (
                        <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/30 whitespace-nowrap">
                          Partial Lot ({newRfqQty}/{currentModelMaxQty})
                        </Badge>
                      )}
                      {newRfqQty === currentModelMaxQty && (
                        <Badge variant="outline" className="text-[10px] text-emerald-500 border-emerald-500/30 whitespace-nowrap">
                          Full Lot ({newRfqQty})
                        </Badge>
                      )}
                    </div>
                  </div>
                )}

                {/* 1.3 STEEL DEMAND SPECIFICATIONS (LIST FORMAT) */}
                {newRfqProjectName && newRfqSteel > 0 && (
                  <div className="p-2.5 rounded-lg bg-background border border-border/80 shadow-2xs space-y-2">
                    <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
                      <span>Steel Demand</span>
                      <span className="text-[10px] text-primary bg-primary/10 px-1.5 py-0.2 rounded font-mono font-medium">
                        +3.0% scrap
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-muted/30 rounded p-1.5 border border-border/50">
                        <div className="text-[10px] text-muted-foreground">Net Steel (NX)</div>
                        <div className="font-mono font-bold text-foreground mt-0.5">
                          {newRfqSteel.toLocaleString()} t
                        </div>
                      </div>
                      <div className="bg-primary/5 rounded p-1.5 border border-primary/20">
                        <div className="text-[10px] text-primary font-medium">Gross Steel (TM)</div>
                        <div className="font-mono font-bold text-primary mt-0.5">
                          ~{Math.round(newRfqSteel * 1.03).toLocaleString()} t
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Incomplete warning panel */}
                {incompleteProjectWarning && (
                  <div className="p-2.5 rounded-lg bg-yellow-950/20 border border-yellow-500/20 space-y-2">
                    <div className="flex gap-2">
                      <AlertTriangle className="h-4 w-4 text-yellow-500 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-yellow-400">
                          Incomplete Technical Specs
                        </div>
                        <p className="text-[11px] text-yellow-200/80 leading-tight">
                          Missing data: <strong>{incompleteProjectWarning}</strong>. Cannot pre-load all fields.
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2 pt-0.5">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setReminderSent(true)}
                        disabled={reminderSent}
                        className={`text-[11px] h-6 px-2.5 rounded flex items-center gap-1 ${
                          reminderSent
                            ? "bg-muted border border-zinc-700 text-zinc-500"
                            : "bg-yellow-600 hover:bg-yellow-500 text-foreground"
                        }`}
                      >
                        <Send className="h-3 w-3" />
                        {reminderSent ? "Reminder Sent!" : "Remind Dept."}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setBypassWarning(true)}
                        className="text-[11px] h-6 px-2 text-yellow-300 font-medium hover:bg-yellow-500/10"
                      >
                        Proceed Anyway
                      </Button>
                    </div>
                  </div>
                )}

                {/* 2. TARGET MANUFACTURERS (TORREROS) */}
                <div className="space-y-1.5 flex flex-col">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Factory className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Target Manufacturers</span>
                    </label>
                    <span className="text-[10px] text-muted-foreground font-mono bg-muted/60 px-1.5 py-0.5 rounded border border-border/50">
                      {newRfqManufacturers.length} selected
                    </span>
                  </div>
                  <div className="p-2 bg-background border border-border rounded-lg space-y-1 max-h-[170px] overflow-y-auto shadow-xs">
                    {manufacturers
                      .filter((m) => m.active)
                      .map((m) => {
                        const cap = capabilities.find((c) => c.manufacturerId === m.id);
                        const isCapable =
                          !newRfqModel || (cap && cap.supportedModels.some((sm: string) => sm === newRfqModel || newRfqModel.includes(sm) || sm.includes(newRfqModel)));
                        const isChecked = newRfqManufacturers.includes(m.name);

                        return (
                          <label
                            key={m.id}
                            className={`flex items-center justify-between text-xs px-2 py-1.5 rounded transition-colors select-none ${
                              isCapable
                                ? isChecked
                                  ? "bg-primary/10 border border-primary/30 text-foreground cursor-pointer font-medium"
                                  : "hover:bg-muted/60 text-muted-foreground hover:text-foreground cursor-pointer"
                                : "text-muted-foreground/40 cursor-not-allowed bg-muted/10"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                disabled={!isCapable}
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setNewRfqManufacturers([...newRfqManufacturers, m.name]);
                                  } else {
                                    setNewRfqManufacturers(
                                      newRfqManufacturers.filter((name) => name !== m.name),
                                    );
                                  }
                                }}
                                className="rounded border-border text-primary focus:ring-primary disabled:opacity-40"
                              />
                              <span>
                                {m.name} <span className="text-[10px] opacity-70">({m.region})</span>
                              </span>
                            </div>

                            {!isCapable && (
                              <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-red-500/10 text-red-400 border border-red-500/20">
                                No Capacity
                              </span>
                            )}
                          </label>
                        );
                      })}
                  </div>
                </div>

                {/* 3. SUPPLY CHAIN ALLOCATION */}
                <div className="space-y-3 pt-2 border-t border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                      Supply Chain Allocation
                    </span>
                    <span className="text-[10px] text-muted-foreground">4 Component Families</span>
                  </div>

                  {/* 1. STEEL ALLOCATION */}
                  <div className="p-2.5 rounded-lg border border-border/70 bg-background/50 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-primary" /> Steel Allocation
                      </span>
                      {newRfqProjectName && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isSteelLocked) {
                              setConfirmDialog({
                                open: true,
                                title: "Override Warning",
                                desc: "Are you sure you want to override the default steel supplier allocated to this project?",
                                onConfirm: () => setIsSteelLocked(false),
                              });
                            } else {
                              setIsSteelLocked(true);
                            }
                          }}
                          className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                            isSteelLocked
                              ? "text-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
                              : "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20"
                          }`}
                        >
                          {isSteelLocked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                          {isSteelLocked ? "Locked" : "Unlocked"}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10.5px] text-muted-foreground">Steel Supplier</span>
                      <select
                        required
                        disabled={isSteelLocked && !!newRfqProjectName}
                        value={newRfqProvider}
                        onChange={(e) => {
                          setNewRfqProvider(e.target.value);
                          setNewRfqContract("");
                        }}
                        className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
                      >
                        <option value="">-- Select Steel Supplier --</option>
                        {steelProvidersDB.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10.5px] text-muted-foreground">Steel Contract</span>
                      <select
                        required
                        disabled={isSteelLocked && !!newRfqProjectName}
                        value={newRfqContract}
                        onChange={(e) => setNewRfqContract(e.target.value)}
                        className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
                      >
                        <option value="">-- Select Steel Contract --</option>
                        {filteredContracts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.contractName || c.id}
                          </option>
                        ))}
                        <option value="SPOT">SPOT</option>
                      </select>
                    </div>
                  </div>

                  {/* 2. FLANGES ALLOCATION */}
                  <div className="p-2.5 rounded-lg border border-border/70 bg-background/50 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                        <CircleDot className="h-3.5 w-3.5 text-primary" /> Flanges Allocation
                      </span>
                      {newRfqProjectName && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isFlangesLocked) {
                              setConfirmDialog({
                                open: true,
                                title: "Override Warning",
                                desc: "Are you sure you want to override the default flanges allocated to this project?",
                                onConfirm: () => setIsFlangesLocked(false),
                              });
                            } else {
                              setIsFlangesLocked(true);
                            }
                          }}
                          className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                            isFlangesLocked
                              ? "text-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
                              : "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20"
                          }`}
                        >
                          {isFlangesLocked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                          {isFlangesLocked ? "Locked" : "Unlocked"}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10.5px] text-muted-foreground">Flanges Supplier</span>
                      <select
                        required
                        disabled={isFlangesLocked && !!newRfqProjectName}
                        value={newRfqFlangesProvider}
                        onChange={(e) => {
                          setNewRfqFlangesProvider(e.target.value);
                          setNewRfqFlangesContract("");
                        }}
                        className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
                      >
                        <option value="">-- Select Flanges Supplier --</option>
                        {flangesProvidersDB.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10.5px] text-muted-foreground">Flanges Contract</span>
                      <select
                        required
                        disabled={isFlangesLocked && !!newRfqProjectName}
                        value={newRfqFlangesContract}
                        onChange={(e) => setNewRfqFlangesContract(e.target.value)}
                        className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
                      >
                        <option value="">-- Select Flanges Contract --</option>
                        {filteredFlangesContracts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.contractName || c.id}
                          </option>
                        ))}
                        <option value="SPOT">SPOT</option>
                      </select>
                    </div>
                  </div>

                  {/* 3. DOOR FRAMES ALLOCATION */}
                  <div className="p-2.5 rounded-lg border border-border/70 bg-background/50 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                        <DoorClosed className="h-3.5 w-3.5 text-primary" /> Door Frames Allocation
                      </span>
                      {newRfqProjectName && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isDoorFramesLocked) {
                              setConfirmDialog({
                                open: true,
                                title: "Override Warning",
                                desc: "Are you sure you want to override the default door frames allocated to this project?",
                                onConfirm: () => setIsDoorFramesLocked(false),
                              });
                            } else {
                              setIsDoorFramesLocked(true);
                            }
                          }}
                          className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                            isDoorFramesLocked
                              ? "text-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
                              : "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20"
                          }`}
                        >
                          {isDoorFramesLocked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                          {isDoorFramesLocked ? "Locked" : "Unlocked"}
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10.5px] text-muted-foreground">Door Frames Supplier</span>
                      <select
                        required
                        disabled={isDoorFramesLocked && !!newRfqProjectName}
                        value={newRfqDoorFramesProvider}
                        onChange={(e) => {
                          setNewRfqDoorFramesProvider(e.target.value);
                          setNewRfqDoorFramesContract("");
                        }}
                        className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
                      >
                        <option value="">-- Select Door Frames Supplier --</option>
                        {doorFramesProvidersDB.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10.5px] text-muted-foreground">Door Frames Contract</span>
                      <select
                        required
                        disabled={isDoorFramesLocked && !!newRfqProjectName}
                        value={newRfqDoorFramesContract}
                        onChange={(e) => setNewRfqDoorFramesContract(e.target.value)}
                        className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
                      >
                        <option value="">-- Select Door Frames Contract --</option>
                        {filteredDoorFramesContracts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.contractName || c.id}
                          </option>
                        ))}
                        <option value="SPOT">SPOT</option>
                      </select>
                    </div>
                  </div>

                  {/* 4. INTERNALS ALLOCATION */}
                  <div className="p-2.5 rounded-lg border border-border/70 bg-background/50 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                        <Boxes className="h-3.5 w-3.5 text-primary" /> Internals Allocation
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono">
                          {newRfqInternalsAllocations.length} {newRfqInternalsAllocations.length === 1 ? "Contract" : "Contracts"}
                        </Badge>
                        {newRfqProjectName && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isInternalsLocked) {
                                setConfirmDialog({
                                  open: true,
                                  title: "Override Warning",
                                  desc: "Are you sure you want to override the default internals contracts allocated to this project?",
                                  onConfirm: () => setIsInternalsLocked(false),
                                });
                              } else {
                                setIsInternalsLocked(true);
                              }
                            }}
                            className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded transition-colors ${
                              isInternalsLocked
                                ? "text-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
                                : "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20"
                            }`}
                          >
                            {isInternalsLocked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                            {isInternalsLocked ? "Locked" : "Unlocked"}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Internals Contracts List */}
                    <div className="space-y-2">
                      {newRfqInternalsAllocations.map((alloc, idx) => {
                        const rowContracts = internalsContractsDB.filter(
                          (c: any) => !alloc.supplierName || c.supplierName === alloc.supplierName,
                        );

                        if (isInternalsLocked) {
                          return (
                            <div
                              key={alloc.id || idx}
                              className="p-2 rounded-md bg-muted/40 border border-border/60 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                                  {alloc.packageCategory || `Package #${idx + 1}`}
                                </span>
                                <span className="font-mono text-[11px] text-primary font-semibold">
                                  {alloc.contractId || "SPOT"}
                                </span>
                              </div>
                              <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                                <span>Supplier: <strong className="text-foreground font-medium">{alloc.supplierName || "—"}</strong></span>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={alloc.id || idx}
                            className="p-2 rounded-md bg-background border border-border/80 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <Input
                                value={alloc.packageCategory || ""}
                                onChange={(e) => updateInternalsAlloc(alloc.id, "packageCategory", e.target.value)}
                                placeholder="Package (e.g. Lift, Cables, Ladders)"
                                className="h-6 text-[10.5px] px-2 bg-muted/50 border-border text-foreground"
                              />
                              {newRfqInternalsAllocations.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeInternalsAlloc(alloc.id)}
                                  className="text-muted-foreground hover:text-red-400 p-1 rounded"
                                  title="Remove Contract Allocation"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <div>
                                <span className="text-[9.5px] text-muted-foreground block mb-0.5">Supplier</span>
                                <select
                                  value={alloc.supplierName}
                                  onChange={(e) => {
                                    const newSupp = e.target.value;
                                    const matching = internalsContractsDB.filter((c: any) => c.supplierName === newSupp);
                                    const newCtr = matching[0]?.id || "SPOT";
                                    const suggestedPkg = getPackageNameForContract(newCtr, matching[0], newSupp, idx);
                                    updateInternalsAlloc(alloc.id, "supplierName", newSupp);
                                    updateInternalsAlloc(alloc.id, "contractId", newCtr);
                                    updateInternalsAlloc(alloc.id, "packageCategory", suggestedPkg);
                                  }}
                                  className="w-full h-7 text-[11px] bg-background rounded border border-border text-foreground px-1.5 focus:ring-1 focus:ring-primary"
                                >
                                  <option value="">-- Supplier --</option>
                                  {internalsProvidersDB.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <span className="text-[9.5px] text-muted-foreground block mb-0.5">Contract</span>
                                <select
                                  value={alloc.contractId}
                                  onChange={(e) => {
                                    const newCtr = e.target.value;
                                    const cObj = internalsContractsDB.find((c: any) => c.id === newCtr);
                                    const suggestedPkg = getPackageNameForContract(newCtr, cObj, alloc.supplierName, idx);
                                    updateInternalsAlloc(alloc.id, "contractId", newCtr);
                                    updateInternalsAlloc(alloc.id, "packageCategory", suggestedPkg);
                                  }}
                                  className="w-full h-7 text-[11px] bg-background rounded border border-border text-foreground px-1.5 focus:ring-1 focus:ring-primary"
                                >
                                  <option value="">-- Contract --</option>
                                  {rowContracts.map((c: any) => (
                                    <option key={c.id} value={c.id}>
                                      {c.contractName || c.id}
                                    </option>
                                  ))}
                                  <option value="SPOT">SPOT</option>
                                </select>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {!isInternalsLocked && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addInternalsAlloc}
                        className="w-full h-7 text-[11px] border-dashed border-border hover:bg-muted/50 flex items-center justify-center gap-1.5 text-muted-foreground hover:text-foreground"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add Internals Contract</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: 8 cols (~67%) - TABBED WORKBENCH */}
              <div className="col-span-12 lg:col-span-8 flex flex-col min-h-0 bg-background overflow-hidden">
                <Tabs
                  value={rfqModalTab}
                  onValueChange={(val) => setRfqModalTab(val as "scope" | "bom")}
                  className="flex-1 min-h-0 flex flex-col"
                >
                  {/* Tabs Header Strip */}
                  <div className="px-4 py-2 border-b border-border bg-muted/20 flex items-center justify-between shrink-0">
                    <TabsList className="h-8 bg-muted/60 p-0.5">
                      <TabsTrigger value="scope" className="text-xs h-7 px-3 flex items-center gap-1.5">
                        <Wrench className="h-3.5 w-3.5 text-primary" />
                        <span>Conversion Scope</span>
                        <Badge variant="secondary" className="text-[10px] h-4 px-1.5 ml-1">
                          {newRfqConversionItems.length}
                        </Badge>
                      </TabsTrigger>
                      <TabsTrigger value="bom" className="text-xs h-7 px-3 flex items-center gap-1.5">
                        <ClipboardList className="h-3.5 w-3.5 text-blue-500" />
                        <span>Direct Buy</span>
                        <Badge variant="secondary" className="text-[10px] h-4 px-1.5 ml-1">
                          {newRfqBOM.length}
                        </Badge>
                      </TabsTrigger>
                    </TabsList>

                    {rfqModalTab === "scope" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setNewRfqConversionItems([
                            ...newRfqConversionItems,
                            { id: `c-extra-${Date.now()}`, name: "" },
                          ])
                        }
                        className="h-7 text-xs border-border hover:bg-muted/50 text-primary"
                      >
                        <Plus className="h-3 w-3 mr-1" /> Add Custom Package
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setNewRfqBOM([
                            ...newRfqBOM,
                            {
                              id: `extra-${Date.now()}`,
                              name: "",
                              qty: 1,
                              type: "extra",
                              unitPrice: 0,
                              totalPrice: 0,
                            },
                          ])
                        }
                        className="h-7 text-xs border-border hover:bg-muted/50 text-primary"
                      >
                        <Plus className="h-3 w-3 mr-1" /> Add Direct Buy Component
                      </Button>
                    )}
                  </div>

                  {/* TAB 1: CONVERSION SCOPE */}
                  <TabsContent value="scope" className="flex-1 min-h-0 flex flex-col p-4 m-0 overflow-hidden space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground px-1 shrink-0">
                      <span>Standard work breakdown items to be priced by the selected tower fabricators:</span>
                      <span className="font-mono text-[11px]">{newRfqConversionItems.length} items configured</span>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto border border-border rounded-lg bg-card/40">
                      <Table className="relative w-full border-collapse">
                        <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-sm border-b border-border shadow-xs">
                          <TableRow className="h-7 border-none hover:bg-transparent">
                            <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 pl-3">
                              Fabrication & Assembly Scope Package
                            </TableHead>
                            <TableHead className="w-36 text-right text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                              Quote (€)
                            </TableHead>
                            <TableHead className="w-10 py-1"></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {newRfqConversionItems.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={3} className="h-32 text-center text-xs text-muted-foreground">
                                Select a project to populate the standard conversion scope packages.
                              </TableCell>
                            </TableRow>
                          ) : (
                            (() => {
                              const groups: Record<
                                string,
                                { idx: number; item: any; cleanName: string }[]
                              > = {};
                              newRfqConversionItems.forEach((item, idx) => {
                                const parts = item.name.split(": ");
                                const category = parts.length > 1 ? parts[0] : "Other Scope";
                                const cleanName =
                                  parts.length > 1 ? parts.slice(1).join(": ") : item.name;
                                if (!groups[category]) groups[category] = [];
                                groups[category].push({ idx, item, cleanName });
                              });

                              return Object.entries(groups).map(([category, items]) => (
                                <Fragment key={category}>
                                  <TableRow className="bg-muted/40 h-6">
                                    <TableCell
                                      colSpan={3}
                                      className="py-1 px-3 text-[11px] font-bold text-primary uppercase tracking-wider"
                                    >
                                      {category}
                                    </TableCell>
                                  </TableRow>
                                  {items.map(({ idx, item, cleanName }) => (
                                    <TableRow
                                      key={item.id}
                                      className="h-8 border-b border-border/50 hover:bg-muted/20"
                                    >
                                      <TableCell className="p-1 pl-3">
                                        <Input
                                          value={cleanName}
                                          onChange={(e) => {
                                            const newItems = [...newRfqConversionItems];
                                            const newVal = e.target.value;
                                            newItems[idx].name =
                                              category !== "Other Scope"
                                                ? `${category}: ${newVal}`
                                                : newVal;
                                            setNewRfqConversionItems(newItems);
                                          }}
                                          placeholder="Scope description"
                                          className="h-7 text-xs border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-background text-foreground"
                                        />
                                      </TableCell>
                                      <TableCell className="p-1 text-right">
                                        <Input
                                          disabled
                                          placeholder="To be quoted"
                                          className="h-7 text-xs text-right border-border bg-muted/20 text-muted-foreground/70"
                                        />
                                      </TableCell>
                                      <TableCell className="p-1 text-center">
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          onClick={() =>
                                            setNewRfqConversionItems(
                                              newRfqConversionItems.filter((i) => i.id !== item.id),
                                            )
                                          }
                                          className="h-6 w-6 text-red-400 hover:bg-red-400/10 rounded"
                                        >
                                          <XCircle className="h-3.5 w-3.5" />
                                        </Button>
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </Fragment>
                              ));
                            })()
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* TAB 2: DIRECT BUY */}
                  <TabsContent value="bom" className="flex-1 min-h-0 flex flex-col p-4 m-0 overflow-hidden space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground px-1 shrink-0">
                      <span>Direct buy components & materials supplied to the tower fabricator:</span>
                      <span className="font-mono text-[11px]">
                        Total Value:{" "}
                        <strong className="text-foreground">
                          €{totalBomSum.toLocaleString()}
                        </strong>
                      </span>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto border border-border rounded-lg bg-card/40">
                      <Table className="relative w-full border-collapse">
                        <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur-sm border-b border-border shadow-xs">
                          <TableRow className="h-7 border-none hover:bg-transparent">
                            <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 pl-3 min-w-[220px]">
                              Component
                            </TableHead>
                            <TableHead className="w-20 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-center">
                              Qty
                            </TableHead>
                            <TableHead className="w-28 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-right">
                              Unit Price (€)
                            </TableHead>
                            <TableHead className="w-28 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-right">
                              Total (€)
                            </TableHead>
                            <TableHead className="w-10 py-1"></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {newRfqBOM.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} className="h-32 text-center text-xs text-muted-foreground">
                                Select a project to preload the Bill of Materials (BOM).
                              </TableCell>
                            </TableRow>
                          ) : (
                            ["steel", "flanges", "doorframes", "internals", "extra"].map((category) => {
                              const items = newRfqBOM.filter((i: any) => i.type === category);
                              if (items.length === 0) return null;

                              const titleMap: Record<string, string> = {
                                steel: "Steel Plates",
                                flanges: "Flanges",
                                doorframes: "Door Frames",
                                internals: "Internal Components",
                                extra: "Additional Components",
                              };

                              return (
                                <Fragment key={category}>
                                  <TableRow className="bg-muted/40 h-6">
                                    <TableCell
                                      colSpan={5}
                                      className="py-1 px-3 text-[11px] font-bold text-primary uppercase tracking-wider"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span>{titleMap[category]}</span>
                                        <div className="flex items-center gap-2 font-normal text-[10.5px] normal-case">
                                          {category === "steel" && newRfqProvider && (
                                            <span className="text-muted-foreground">Supplier: <strong className="text-foreground">{newRfqProvider}</strong> · Contract: <strong className="text-primary font-mono">{newRfqContract || "SPOT"}</strong></span>
                                          )}
                                          {category === "flanges" && newRfqFlangesProvider && (
                                            <span className="text-muted-foreground">Supplier: <strong className="text-foreground">{newRfqFlangesProvider}</strong> · Contract: <strong className="text-primary font-mono">{newRfqFlangesContract || "SPOT"}</strong></span>
                                          )}
                                          {category === "doorframes" && newRfqDoorFramesProvider && (
                                            <span className="text-muted-foreground">Supplier: <strong className="text-foreground">{newRfqDoorFramesProvider}</strong> · Contract: <strong className="text-primary font-mono">{newRfqDoorFramesContract || "SPOT"}</strong></span>
                                          )}
                                          {category === "internals" && (
                                            newRfqInternalsAllocations.length > 0 ? (
                                              <div className="flex flex-wrap items-center gap-1.5 font-normal text-[10px] normal-case">
                                                {newRfqInternalsAllocations.map((c, i) => (
                                                  <span key={i} className="text-muted-foreground bg-background/60 px-1.5 py-0.5 rounded border border-border/50">
                                                    <span className="text-primary font-semibold mr-1">{c.packageCategory || `Pkg #${i + 1}`}:</span>
                                                    <strong className="text-foreground mr-1">{c.supplierName}</strong>
                                                    <span className="font-mono text-primary font-semibold">({c.contractId})</span>
                                                  </span>
                                                ))}
                                              </div>
                                            ) : newRfqInternalsProvider ? (
                                              <span className="text-muted-foreground">Supplier: <strong className="text-foreground">{newRfqInternalsProvider}</strong> · Contract: <strong className="text-primary font-mono">{newRfqInternalsContract || "SPOT"}</strong></span>
                                            ) : null
                                          )}
                                        </div>
                                      </div>
                                    </TableCell>
                                  </TableRow>
                                  {items.map((item: any) => {
                                    const idx = newRfqBOM.findIndex((i) => i.id === item.id);
                                    return (
                                      <TableRow
                                        key={item.id}
                                        className="h-8 border-b border-border/50 hover:bg-muted/20"
                                      >
                                        <TableCell className="p-1 pl-3">
                                          <Input
                                            title={item.name}
                                            value={item.name}
                                            onChange={(e) => {
                                              const newBom = [...newRfqBOM];
                                              newBom[idx].name = e.target.value;
                                              setNewRfqBOM(newBom);
                                            }}
                                            placeholder="Component name"
                                            className="h-7 text-xs border-transparent hover:border-border focus:border-primary bg-transparent focus:bg-background text-foreground"
                                          />
                                        </TableCell>
                                        <TableCell className="p-1">
                                          <Input
                                            type="number"
                                            value={item.qty || ""}
                                            onChange={(e) => {
                                              const newBom = [...newRfqBOM];
                                              const newQty = Number(e.target.value);
                                              newBom[idx].qty = newQty;
                                              newBom[idx].totalPrice =
                                                newQty * Number(newBom[idx].unitPrice || 0);
                                              setNewRfqBOM(newBom);
                                            }}
                                            className="h-7 text-xs border-border bg-background/50 text-foreground text-center"
                                          />
                                        </TableCell>
                                        <TableCell className="p-1">
                                          <div className="relative flex items-center">
                                            <span className="absolute left-2 text-[11px] text-muted-foreground">
                                              {getCurrencySymbol(item.currency || "EUR")}
                                            </span>
                                            <Input
                                              type="number"
                                              value={item.unitPrice || ""}
                                              onChange={(e) => {
                                                const newBom = [...newRfqBOM];
                                                const price = Number(e.target.value);
                                                newBom[idx].unitPrice = price;
                                                newBom[idx].totalPrice =
                                                  price * Number(newBom[idx].qty || 0);
                                                setNewRfqBOM(newBom);
                                              }}
                                              placeholder="0.00"
                                              className="h-7 text-xs border-border bg-background/50 text-foreground w-full text-right pl-5"
                                            />
                                          </div>
                                        </TableCell>
                                        <TableCell className="p-1 text-right align-middle text-xs font-mono font-semibold text-foreground">
                                          {item.totalPrice
                                            ? `${getCurrencySymbol(item.currency || "EUR")} ${item.totalPrice.toLocaleString()}`
                                            : `${getCurrencySymbol(item.currency || "EUR")} 0`}
                                        </TableCell>
                                        <TableCell className="p-1 text-center">
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() =>
                                              setNewRfqBOM(newRfqBOM.filter((i) => i.id !== item.id))
                                            }
                                            className="h-6 w-6 text-red-400 hover:bg-red-400/10 rounded"
                                          >
                                            <XCircle className="h-3.5 w-3.5" />
                                          </Button>
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                                </Fragment>
                              );
                            })
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>
                </Tabs>
              </div>
            </div>

            {/* 3. PINNED BOTTOM FOOTER */}
            <div className="px-6 py-2.5 border-t border-border bg-muted/30 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span>
                  Project:{" "}
                  <strong className="text-foreground">
                    {newRfqProjectName || "None selected"}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Suppliers:{" "}
                  <strong className="text-foreground">{newRfqManufacturers.length}</strong>
                </span>
                <span>•</span>
                <span>
                  BOM Total:{" "}
                  <strong className="text-foreground font-mono">
                    €{totalBomSum.toLocaleString()}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCreatingRfq(false)}
                  className="h-8 text-xs border-border hover:bg-muted text-foreground"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting}
                  className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-sm"
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 animate-spin" />
                      Dispatching...
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Send className="h-3.5 w-3.5" />
                      Create & Dispatch RFQs
                    </span>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* DIALOG SHEET 4: REGISTRATION FORM FOR TECHNICAL CAPABILITIES */}
      <Sheet open={isRegisteringCap} onOpenChange={setIsRegisteringCap}>
        <SheetContent className="sm:max-w-md bg-background border-border text-foreground">
          <SheetHeader className="mb-6">
            <SheetTitle className="text-foreground">Register Technical Limitations</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              Configure section capacity limits and approved models for the
              manufacturer.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleRegisterCap} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">
                {t("conversion.cap.col.manu")}
              </label>
              <select
                required
                value={selectedCapManuId}
                onChange={(e) => {
                  setSelectedCapManuId(e.target.value);
                  const cap = capabilities.find((c) => c.manufacturerId === e.target.value);
                  if (cap) {
                    setNewCapTotalSections(cap.totalSections);
                    setNewCapAssignedSections(cap.assignedSections);
                    setNewCapModels(cap.supportedModels);
                  }
                }}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
              >
                <option value="">-- Select Manufacturer --</option>
                {manufacturers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">
                Total Capacity (Tower Sections)
              </label>
              <Input
                type="number"
                required
                value={newCapTotalSections}
                onChange={(e) => setNewCapTotalSections(Number(e.target.value))}
                className="h-9 border-white/10 text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">
                Currently Assigned Sections
              </label>
              <Input
                type="number"
                required
                value={newCapAssignedSections}
                onChange={(e) => setNewCapAssignedSections(Number(e.target.value))}
                className="h-9 border-white/10 text-white"
              />
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Approved Tower Models
              </label>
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
                  Add
                </Button>
              </div>

              {/* List of currently homolated models in form */}
              <div className="flex flex-wrap gap-1 mt-2">
                {newCapModels.map((model) => (
                  <Badge
                    key={model}
                    className="bg-primary/20 text-primary-tint border border-primary/20 flex items-center gap-1.5 text-[11px] py-1 px-2.5 rounded-lg"
                  >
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
              <Button type="submit" disabled={isSubmitting} className="bg-primary hover:bg-primary/90 text-white">
                Save Limitations
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
      {/* DIALOG 6: SPLIT AWARD CONFIRMATION */}
      <Dialog open={splitAwardDialogOpen} onOpenChange={setSplitAwardDialogOpen}>
        <DialogContent className="sm:max-w-[425px] bg-background border-border text-foreground z-[200]">
          <DialogHeader>
            <DialogTitle>Adjudicar Oferta</DialogTitle>
            <DialogDescription>
              Confirm the number of towers you wish to award to{" "}
              <strong>{splitAwardTarget?.manuName}</strong> para el proyecto{" "}
              <strong>{splitAwardTarget?.projName}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="flex justify-between items-center bg-muted/30 p-3 rounded-lg border border-border">
              <span className="text-sm font-medium text-muted-foreground">Pending Towers:</span>
              <span className="text-lg font-bold text-primary">{splitAwardTarget?.maxQty}</span>
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <label htmlFor="awardedQty" className="text-right text-sm font-semibold">
                Cantidad:
              </label>
              <Input
                id="awardedQty"
                type="number"
                min={1}
                max={splitAwardTarget?.maxQty}
                value={splitAwardQty}
                onChange={(e) => {
                  let val = parseInt(e.target.value);
                  if (isNaN(val)) val = 0;
                  if (splitAwardTarget && val > splitAwardTarget.maxQty)
                    val = splitAwardTarget.maxQty;
                  setSplitAwardQty(val);
                }}
                className="col-span-3 h-10 border-border text-foreground bg-background"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSplitAwardDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={async () => {
                if (!splitAwardTarget) return;

                // Capacity Check
                const manufacturerObj = manufacturers.find(
                  (m) => m.name === splitAwardTarget.manuName,
                );
                if (manufacturerObj) {
                  const cap = capabilities.find((c) => c.manufacturerId === manufacturerObj.id);
                  if (cap) {
                    const free = cap.totalSections - cap.assignedSections;
                    const executeAward = async () => {
                      if (isSubmitting) return;
                      setIsSubmitting(true);
                      try {
                        await handleAwardRfq(splitAwardTarget.rfqId, splitAwardTarget.projectRfqs, splitAwardQty);
                      } finally {
                        setIsSubmitting(false);
                      }
                    };
                    
                    if (splitAwardQty > free) {
                      setConfirmDialog({
                        open: true,
                        title: "⚠️ ALERTA DE SOBRECAPACIDAD ⚠️",
                        desc: `You are awarding ${splitAwardQty} sections, but the factory only has ${free} available in its annual plan. Are you sure you want to force this award and risk delays?`,
                        onConfirm: executeAward
                      });
                      return;
                    }
                  }
                }

                if (isSubmitting) return;
                setIsSubmitting(true);
                try {
                  await handleAwardRfq(splitAwardTarget.rfqId, splitAwardTarget.projectRfqs, splitAwardQty);
                } finally {
                  setIsSubmitting(false);
                }
              }}
              disabled={isSubmitting || splitAwardQty < 1 || splitAwardQty > (splitAwardTarget?.maxQty || 0)}
            >
              Confirm Award
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 7: EDIT RFQ */}
      <Dialog open={editRfqOpen} onOpenChange={setEditRfqOpen}>
        <DialogContent className="sm:max-w-[400px] bg-background border-border text-foreground z-[200]">
          <DialogHeader>
            <DialogTitle>Edit Status and Quantity</DialogTitle>
            <DialogDescription>
              Manually modify the record for this quote.
            </DialogDescription>
          </DialogHeader>
          {editRfqData &&
            (() => {
              const proj = projectsDB.find((p) => p.name === editRfqData.project);
              const projectTotalQty = proj?.qty || 18;
              const alreadyAwardedQty = rfqs
                .filter(
                  (r) =>
                    r.project === editRfqData.project &&
                    r.status === "Adjudicado" &&
                    r.id !== editRfqData.id,
                )
                .reduce((sum, r) => sum + r.qty, 0);
              const maxAvailable = projectTotalQty - alreadyAwardedQty;

              const oldWeight = STATE_WEIGHT[editRfqData.originalStatus] ?? 0;
              const newWeight = STATE_WEIGHT[editRfqData.status] ?? 0;
              const isTerminalExit =
                (editRfqData.originalStatus === "No Asignado" ||
                  editRfqData.originalStatus === "Rechazado") &&
                newWeight > 0;
              const isBackward = newWeight < oldWeight && !isTerminalExit && newWeight >= 0;

              const requireJustification =
                isBackward || isTerminalExit || editRfqData.originalStatus === "Adjudicado";

              return (
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Status</label>
                    <select
                      className="w-full h-10 bg-background rounded-md border border-border text-foreground px-3 focus:ring-primary"
                      value={editRfqData.status}
                      onChange={(e) => setEditRfqData({ ...editRfqData, status: e.target.value })}
                    >
                      <option value="Pendiente">Pending</option>
                      <option value="En Revisión">Under Review</option>
                      <option value="Cotizado">Quoted</option>
                      <option value="Adjudicado">Awarded</option>
                      <option value="No Asignado">No Asignado</option>
                      <option value="Rechazado">Rejected</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium flex justify-between">
                      <span>Number of Towers</span>
                      <span className="text-muted-foreground text-[10px]">Max: {maxAvailable}</span>
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={maxAvailable}
                      className={`h-10 border-border text-foreground bg-background ${editRfqData.qty > maxAvailable ? "border-red-500" : ""}`}
                      value={editRfqData.qty}
                      onChange={(e) =>
                        setEditRfqData({ ...editRfqData, qty: parseInt(e.target.value) || 0 })
                      }
                    />
                    {editRfqData.qty > maxAvailable && (
                      <p className="text-[10px] text-red-400">
                        Cannot award {editRfqData.qty} towers. Only {maxAvailable}{" "}
                        disponibles.
                      </p>
                    )}
                  </div>
                  {requireJustification && (
                    <div className="space-y-2 p-3 bg-red-950/20 border border-red-500/30 rounded-lg">
                      <label className="text-sm font-medium text-red-400">
                        Edit Justification (Required)
                      </label>
                      <Input
                        placeholder="Motivo del cambio..."
                        className="border-red-500/50 bg-background text-foreground"
                        value={editRfqData.justification || ""}
                        onChange={(e) =>
                          setEditRfqData({ ...editRfqData, justification: e.target.value })
                        }
                      />
                      <p className="text-[10px] text-red-300">
                        {editRfqData.originalStatus === "Adjudicado"
                          ? "This RFQ was already awarded."
                          : isBackward
                            ? "You are rolling back the negotiation status."
                            : "You are reviving an RFQ from a terminal status."}{" "}
                        The change will be recorded in audit logs.
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditRfqOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-primary hover:bg-primary/90 text-white"
              disabled={
                editRfqData &&
                (() => {
                  const proj = projectsDB.find((p) => p.name === editRfqData.project);
                  const alreadyAwardedQty = rfqs
                    .filter(
                      (r) =>
                        r.project === editRfqData.project &&
                        r.status === "Adjudicado" &&
                        r.id !== editRfqData.id,
                    )
                    .reduce((sum, r) => sum + r.qty, 0);
                  return editRfqData.qty > (proj?.qty || 18) - alreadyAwardedQty;
                })()
              }
              onClick={async () => {
                if (!editRfqData) return;

                const oldWeight = STATE_WEIGHT[editRfqData.originalStatus] ?? 0;
                const newWeight = STATE_WEIGHT[editRfqData.status] ?? 0;
                const isTerminalExit =
                  (editRfqData.originalStatus === "No Asignado" ||
                    editRfqData.originalStatus === "Rechazado") &&
                  newWeight > 0;
                const isBackward = newWeight < oldWeight && !isTerminalExit && newWeight >= 0;
                const requireJustification =
                  isBackward || isTerminalExit || editRfqData.originalStatus === "Adjudicado";

                if (
                  requireJustification &&
                  (!editRfqData.justification || editRfqData.justification.trim() === "")
                ) {
                  alert("You must provide a mandatory justification.");
                  return;
                }

                if (editRfqData.id.startsWith("MOCK-")) {
                  setMockRfqs((prev) =>
                    prev
                      ? prev.map((r) =>
                        r.id === editRfqData.id
                          ? { ...r, status: editRfqData.status as any, qty: editRfqData.qty }
                          : r,
                      )
                      : null,
                  );
                } else {
                  await updateRfqStatus({
                    data: {
                      rfqId: editRfqData.id,
                      status: editRfqData.status,
                      awardedQty: editRfqData.qty,
                      justification: requireJustification ? editRfqData.justification : undefined,
                    },
                  });
                  setRfqs((prev) =>
                    prev.map((r) =>
                      r.id === editRfqData.id
                        ? { ...r, status: editRfqData.status as any, qty: editRfqData.qty }
                        : r,
                    ),
                  );
                }
                setEditRfqOpen(false);
              }}
            >
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* Global Confirm Dialog */}
      <AlertDialog open={confirmDialog.open} onOpenChange={(open) => setConfirmDialog(prev => ({ ...prev, open }))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmDialog.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmDialog.desc}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmDialog(prev => ({ ...prev, open: false }))}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { confirmDialog.onConfirm(); setConfirmDialog(prev => ({ ...prev, open: false })); }}>{t("common.confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
