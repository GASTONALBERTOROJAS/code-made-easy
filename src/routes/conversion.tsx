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
    const [dbManufacturers, allProjects, steelContractsDB, dbRfqs] = await Promise.all([
      getConversionManufacturers().catch(() => []),
      getConversionProjects().catch(() => []),
      getSteelContracts().catch(() => []),
      getConversionRfqs().catch(() => []),
    ]);
    return { dbManufacturers, allProjects, steelContractsDB, dbRfqs };
  },
  component: ConversionPage,
});

function ConversionPage() {
  const location = useLocation();
  const search = Route.useSearch() as any;
  const tab = search?.tab || "dashboard";
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  const { dbManufacturers, allProjects, steelContractsDB, dbRfqs } = Route.useLoaderData();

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
    let finalSteelProvider = primarySteel ? primarySteel.supplierName : "";
    let finalSteelContract = primarySteel ? primarySteel.id : "";
    if (p.projectName.includes("Wilfersdorf")) {
      finalSteelProvider = "NORDEX MOCK SUPPLIER";
      finalSteelContract = "CTR-TEST-2026";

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
  const steelProvidersDB = Array.from(
    new Set(steelContractsDB.map((c: any) => c.supplierName).filter(Boolean)),
  );

  // State Management
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(dbManufacturers as any);
  const [capabilities, setCapabilities] = useState<Capability[]>(initialCapabilities);
  const [rfqs, setRfqs] = useState<Rfq[]>((dbRfqs as any) || []);
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);

  // Portal Simulator State
  const [isSimulatingPortal, setIsSimulatingPortal] = useState(false);
  const [portalInputs, setPortalInputs] = useState<Record<string, number>>({});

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
      const mocks = manufacturers.map((m: any, idx: number) => ({
        manufacturerId: m.id,
        totalSections: 100 + idx * 20,
        assignedSections: idx * 15,
        // MOCK: Manufacturers with even indexes support SG-145 120m and V150 110m
        supportedModels: idx % 2 === 0 ? ["SG-145 120m", "V150 110m"] : ["GE-137 90m"],
      }));
      setCapabilities(mocks);
    }
  }, [manufacturers, capabilities.length]);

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
  const [isSteelLocked, setIsSteelLocked] = useState(true);
  const [newRfqFlangesContract, setNewRfqFlangesContract] = useState("");
  const [isFlangesLocked, setIsFlangesLocked] = useState(true);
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
        setNewRfqModel(proj.model);
        setNewRfqQty(proj.qty);
        setNewRfqSteel(proj.steel);
        setNewRfqFlanges(proj.flanges);
        setNewRfqProvider(proj.steelProvider);
        setNewRfqContract(proj.steelContract);
        setIsSteelLocked(true);
        setNewRfqFlangesContract(proj.flangesAssignments?.[0]?.contractId || "");
        setIsFlangesLocked(true);

        // Pre-fill BOM table
        const bomItems: RfqItem[] = [];
        let index = 1;

        if (proj.steelCosts && proj.steelCosts.length > 0) {
          proj.steelCosts.forEach((cost) => {
            bomItems.push({
              id: `b${index++}-${Date.now()}`,
              name: cost.name,
              qty: proj.steel,
              type: "steel",
              unitPrice: cost.unitPrice,
              totalPrice: proj.steel * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push({
            id: `b${index++}-${Date.now()}`,
            name: `Base Price`,
            qty: proj.steel,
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
              qty: proj.flanges,
              type: "flanges",
              unitPrice: cost.unitPrice,
              totalPrice: proj.flanges * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push({
            id: `b${index++}-${Date.now()}`,
            name: `Base Price`,
            qty: proj.flanges,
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
              qty: proj.qty,
              type: "doorframes",
              unitPrice: cost.unitPrice,
              totalPrice: proj.qty * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push({
            id: `b${index++}-${Date.now()}`,
            name: `Base Price`,
            qty: proj.qty,
            type: "doorframes",
            unitPrice: 0,
            totalPrice: 0,
            currency: "EUR",
          });
        }

        if (proj.towerBOM && proj.towerBOM.length > 0) {
          for (const item of proj.towerBOM) {
            const totalQty = item.qty * proj.qty;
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
              qty: proj.qty,
              type: "internals",
              unitPrice: cost.unitPrice,
              totalPrice: proj.qty * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push(
            {
              id: `b${index++}-${Date.now()}`,
              name: "Internal Lift",
              qty: proj.qty,
              type: "internals",
              unitPrice: 0,
              totalPrice: 0,
              currency: "EUR",
            },
            {
              id: `b${index++}-${Date.now()}`,
              name: "Service Platforms",
              qty: proj.qty * 3,
              type: "internals",
              unitPrice: 0,
              totalPrice: 0,
              currency: "EUR",
            },
            {
              id: `b${index++}-${Date.now()}`,
              name: "Aluminum Ladders",
              qty: proj.qty * 5,
              type: "internals",
              unitPrice: 0,
              totalPrice: 0,
              currency: "EUR",
            },
          );
        }

        setNewRfqBOM(bomItems);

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
  const handleRegisterCap = (e: React.FormEvent) => {
    e.preventDefault();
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
        alert("La cantidad adjudicada supera el total de torres requeridas por el proyecto.");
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
                rejectionReason: "Capacidad completada por otros postores",
              },
            });
          }
          return {
            ...r,
            status: "No Asignado" as const,
            rejectionReason: "Capacidad completada por otros postores",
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

      alert(`¡Oferta adjudicada exitosamente! Se asignaron ${awardedQty} torres.`);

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
    if (!newRfqProjectName) {
      alert("Por favor selecciona un proyecto.");
      return;
    }
    if (newRfqManufacturers.length === 0) {
      alert("Por favor selecciona al menos un torrero (fabricante) para enviarle la cotización.");
      return;
    }

    const newCreatedRfqs: Rfq[] = [];

    for (let index = 0; index < newRfqManufacturers.length; index++) {
      const manuName = newRfqManufacturers[index];
      const manuObj = manufacturers.find((m) => m.name === manuName);
      const newId = `RFQ-${new Date().getFullYear()}-${String(rfqs.length + 1 + index).padStart(3, "0")}`;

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
            flangesTonnage: newRfqFlanges,
            steelProvider: newRfqProvider,
            steelContract: newRfqContract,
            bomItems: newRfqBOM.map((b) => ({
              ...b,
              assignedContractId:
                b.type === "steel"
                  ? newRfqContract
                  : b.type === "flanges"
                    ? newRfqFlangesContract
                    : null,
            })) as any,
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
    setIsSteelLocked(true);
  };

  // Active steel contracts based on selected provider
  const filteredContracts = steelContractsDB.filter(
    (c) => c.status === "active" && (newRfqProvider ? c.supplierName === newRfqProvider : true),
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
    if (filterProject && !rfq.project.toLowerCase().includes(filterProject.toLowerCase()))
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

  return (
    <PageShell title={t("conversion.title")} subtitle={t("conversion.subtitle")}>
      <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
        {/* TAB 1: DASHBOARD PANEL */}
        <TabsContent value="dashboard" className="space-y-6">
          {(() => {
            // --- DATA CALCULATIONS ---
            const capacityData = useMemo(() => {
              if (!manufacturers.length) return [];
              return manufacturers
                .slice(0, 5)
                .map((m) => {
                  const cap = capabilities.find((c) => c.manufacturerId === m.id);
                  const total = cap ? cap.totalSections : 100;
                  const assigned = cap ? cap.assignedSections : 0;
                  const pct = total > 0 ? Math.round((assigned / total) * 100) : 0;
                  
                  let fill = "#10b981"; // Emerald
                  if (pct > 75) fill = "#f59e0b"; // Amber
                  if (pct > 90) fill = "#ef4444"; // Red
                  
                  return {
                    name: m.name,
                    pct,
                    fill,
                  };
                })
                .sort((a, b) => b.pct - a.pct);
            }, [manufacturers, capabilities]);

            const funnelCounts = useMemo(() => {
              const counts = { borrador: 0, negociacion: 0, adjudicado: 0, rechazado: 0 };
              rfqs.forEach((r) => {
                if (r.status === "Cotizado" || r.status === "En Re-negociación") counts.negociacion++;
                else if (r.status === "Adjudicado") counts.adjudicado++;
                else if (r.status === "Rechazado") counts.rechazado++;
                else counts.borrador++;
              });
              return counts;
            }, [rfqs]);

            const funnelData = useMemo(() => [
              { name: "Borrador", value: funnelCounts.borrador, color: "#94a3b8" },
              { name: "En Negociación", value: funnelCounts.negociacion, color: "#f59e0b" },
              { name: "Adjudicados", value: funnelCounts.adjudicado, color: "#10b981" },
              { name: "Rechazados", value: funnelCounts.rechazado, color: "#ef4444" },
            ], [funnelCounts]);

            const totalFunnel = useMemo(() => funnelData.reduce((acc, curr) => acc + curr.value, 0), [funnelData]);

            const volumeData = useMemo(() => {
              const awardedRfqs = rfqs.filter(r => r.status === "Adjudicado");
              const pendingRfqs = rfqs.filter(r => r.status === "Cotizado" || r.status === "En Re-negociación" || r.status === "Pendiente");
              
              const awardedVol = awardedRfqs.reduce((acc, curr) => acc + (curr.qty || 0) * 250, 0) / 1000;
              const pendingVol = pendingRfqs.reduce((acc, curr) => acc + (curr.qty || 0) * 250, 0) / 1000;
              
              return [
                { name: "Adjudicado (t)", value: awardedVol, color: "#10b981" },
                { name: "Pendiente (t)", value: pendingVol, color: "#94a3b8" },
              ];
            }, [rfqs]);

            

            return (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                {/* --- NUEVO CONTROL TOWER PREMIUM --- */}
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
    const [dbManufacturers, allProjects, steelContractsDB, dbRfqs] = await Promise.all([
      getConversionManufacturers().catch(() => []),
      getConversionProjects().catch(() => []),
      getSteelContracts().catch(() => []),
      getConversionRfqs().catch(() => []),
    ]);
    return { dbManufacturers, allProjects, steelContractsDB, dbRfqs };
  },
  component: ConversionPage,
});

function ConversionPage() {
  const location = useLocation();
  const search = Route.useSearch() as any;
  const tab = search?.tab || "dashboard";
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  const { dbManufacturers, allProjects, steelContractsDB, dbRfqs } = Route.useLoaderData();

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
    let finalSteelProvider = primarySteel ? primarySteel.supplierName : "";
    let finalSteelContract = primarySteel ? primarySteel.id : "";
    if (p.projectName.includes("Wilfersdorf")) {
      finalSteelProvider = "NORDEX MOCK SUPPLIER";
      finalSteelContract = "CTR-TEST-2026";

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
  const steelProvidersDB = Array.from(
    new Set(steelContractsDB.map((c: any) => c.supplierName).filter(Boolean)),
  );

  // State Management
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(dbManufacturers as any);
  const [capabilities, setCapabilities] = useState<Capability[]>(initialCapabilities);
  const [rfqs, setRfqs] = useState<Rfq[]>((dbRfqs as any) || []);
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);

  // Portal Simulator State
  const [isSimulatingPortal, setIsSimulatingPortal] = useState(false);
  const [portalInputs, setPortalInputs] = useState<Record<string, number>>({});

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
      const mocks = manufacturers.map((m: any, idx: number) => ({
        manufacturerId: m.id,
        totalSections: 100 + idx * 20,
        assignedSections: idx * 15,
        // MOCK: Manufacturers with even indexes support SG-145 120m and V150 110m
        supportedModels: idx % 2 === 0 ? ["SG-145 120m", "V150 110m"] : ["GE-137 90m"],
      }));
      setCapabilities(mocks);
    }
  }, [manufacturers, capabilities.length]);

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
  const [isSteelLocked, setIsSteelLocked] = useState(true);
  const [newRfqFlangesContract, setNewRfqFlangesContract] = useState("");
  const [isFlangesLocked, setIsFlangesLocked] = useState(true);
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
        setNewRfqModel(proj.model);
        setNewRfqQty(proj.qty);
        setNewRfqSteel(proj.steel);
        setNewRfqFlanges(proj.flanges);
        setNewRfqProvider(proj.steelProvider);
        setNewRfqContract(proj.steelContract);
        setIsSteelLocked(true);
        setNewRfqFlangesContract(proj.flangesAssignments?.[0]?.contractId || "");
        setIsFlangesLocked(true);

        // Pre-fill BOM table
        const bomItems: RfqItem[] = [];
        let index = 1;

        if (proj.steelCosts && proj.steelCosts.length > 0) {
          proj.steelCosts.forEach((cost) => {
            bomItems.push({
              id: `b${index++}-${Date.now()}`,
              name: cost.name,
              qty: proj.steel,
              type: "steel",
              unitPrice: cost.unitPrice,
              totalPrice: proj.steel * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push({
            id: `b${index++}-${Date.now()}`,
            name: `Base Price`,
            qty: proj.steel,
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
              qty: proj.flanges,
              type: "flanges",
              unitPrice: cost.unitPrice,
              totalPrice: proj.flanges * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push({
            id: `b${index++}-${Date.now()}`,
            name: `Base Price`,
            qty: proj.flanges,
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
              qty: proj.qty,
              type: "doorframes",
              unitPrice: cost.unitPrice,
              totalPrice: proj.qty * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push({
            id: `b${index++}-${Date.now()}`,
            name: `Base Price`,
            qty: proj.qty,
            type: "doorframes",
            unitPrice: 0,
            totalPrice: 0,
            currency: "EUR",
          });
        }

        if (proj.towerBOM && proj.towerBOM.length > 0) {
          for (const item of proj.towerBOM) {
            const totalQty = item.qty * proj.qty;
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
              qty: proj.qty,
              type: "internals",
              unitPrice: cost.unitPrice,
              totalPrice: proj.qty * cost.unitPrice,
              currency: cost.currency,
            });
          });
        } else {
          bomItems.push(
            {
              id: `b${index++}-${Date.now()}`,
              name: "Internal Lift",
              qty: proj.qty,
              type: "internals",
              unitPrice: 0,
              totalPrice: 0,
              currency: "EUR",
            },
            {
              id: `b${index++}-${Date.now()}`,
              name: "Service Platforms",
              qty: proj.qty * 3,
              type: "internals",
              unitPrice: 0,
              totalPrice: 0,
              currency: "EUR",
            },
            {
              id: `b${index++}-${Date.now()}`,
              name: "Aluminum Ladders",
              qty: proj.qty * 5,
              type: "internals",
              unitPrice: 0,
              totalPrice: 0,
              currency: "EUR",
            },
          );
        }

        setNewRfqBOM(bomItems);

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
  const handleRegisterCap = (e: React.FormEvent) => {
    e.preventDefault();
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
        alert("La cantidad adjudicada supera el total de torres requeridas por el proyecto.");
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
                rejectionReason: "Capacidad completada por otros postores",
              },
            });
          }
          return {
            ...r,
            status: "No Asignado" as const,
            rejectionReason: "Capacidad completada por otros postores",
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

      alert(`¡Oferta adjudicada exitosamente! Se asignaron ${awardedQty} torres.`);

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
    if (!newRfqProjectName) {
      alert("Por favor selecciona un proyecto.");
      return;
    }
    if (newRfqManufacturers.length === 0) {
      alert("Por favor selecciona al menos un torrero (fabricante) para enviarle la cotización.");
      return;
    }

    const newCreatedRfqs: Rfq[] = [];

    for (let index = 0; index < newRfqManufacturers.length; index++) {
      const manuName = newRfqManufacturers[index];
      const manuObj = manufacturers.find((m) => m.name === manuName);
      const newId = `RFQ-${new Date().getFullYear()}-${String(rfqs.length + 1 + index).padStart(3, "0")}`;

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
            flangesTonnage: newRfqFlanges,
            steelProvider: newRfqProvider,
            steelContract: newRfqContract,
            bomItems: newRfqBOM.map((b) => ({
              ...b,
              assignedContractId:
                b.type === "steel"
                  ? newRfqContract
                  : b.type === "flanges"
                    ? newRfqFlangesContract
                    : null,
            })) as any,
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
    setIsSteelLocked(true);
  };

  // Active steel contracts based on selected provider
  const filteredContracts = steelContractsDB.filter(
    (c) => c.status === "active" && (newRfqProvider ? c.supplierName === newRfqProvider : true),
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
    if (filterProject && !rfq.project.toLowerCase().includes(filterProject.toLowerCase()))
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

  return (
    <PageShell title={t("conversion.title")} subtitle={t("conversion.subtitle")}>
      <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
        {/* TAB 1: DASHBOARD PANEL */}
        <TabsContent value="dashboard" className="space-y-6">
          {(() => {
            // --- DATA CALCULATIONS ---
            const capacityData = useMemo(() => {
              if (!manufacturers.length) return [];
              return manufacturers
                .slice(0, 5)
                .map((m) => {
                  const cap = capabilities.find((c) => c.manufacturerId === m.id);
                  const total = cap ? cap.totalSections : 100;
                  const assigned = cap ? cap.assignedSections : 0;
                  const pct = total > 0 ? Math.round((assigned / total) * 100) : 0;
                  
                  let fill = "#10b981"; // Emerald
                  if (pct > 75) fill = "#f59e0b"; // Amber
                  if (pct > 90) fill = "#ef4444"; // Red
                  
                  return {
                    name: m.name,
                    pct,
                    fill,
                  };
                })
                .sort((a, b) => b.pct - a.pct);
            }, [manufacturers, capabilities]);

            const funnelCounts = useMemo(() => {
              const counts = { borrador: 0, negociacion: 0, adjudicado: 0, rechazado: 0 };
              rfqs.forEach((r) => {
                if (r.status === "Cotizado" || r.status === "En Re-negociación") counts.negociacion++;
                else if (r.status === "Adjudicado") counts.adjudicado++;
                else if (r.status === "Rechazado") counts.rechazado++;
                else counts.borrador++;
              });
              return counts;
            }, [rfqs]);

            const funnelData = useMemo(() => [
              { name: "Borrador", value: funnelCounts.borrador, color: "#94a3b8" },
              { name: "En Negociación", value: funnelCounts.negociacion, color: "#f59e0b" },
              { name: "Adjudicados", value: funnelCounts.adjudicado, color: "#10b981" },
              { name: "Rechazados", value: funnelCounts.rechazado, color: "#ef4444" },
            ], [funnelCounts]);

            const totalFunnel = useMemo(() => funnelData.reduce((acc, curr) => acc + curr.value, 0), [funnelData]);

            const volumeData = useMemo(() => {
              const awardedRfqs = rfqs.filter(r => r.status === "Adjudicado");
              const pendingRfqs = rfqs.filter(r => r.status === "Cotizado" || r.status === "En Re-negociación" || r.status === "Pendiente");
              
              const awardedVol = awardedRfqs.reduce((acc, curr) => acc + (curr.qty || 0) * 250, 0) / 1000;
              const pendingVol = pendingRfqs.reduce((acc, curr) => acc + (curr.qty || 0) * 250, 0) / 1000;
              
              return [
                { name: "Adjudicado (t)", value: awardedVol, color: "#10b981" },
                { name: "Pendiente (t)", value: pendingVol, color: "#94a3b8" },
              ];
            }, [rfqs]);

            return (
              <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">

                {/* --- DASHBOARD ANTERIOR (KPIs, Radar, Costos, Mapas) --- */}
                
              </div>
            );
          })()}
        </TabsContent>\n        {/* Main Log Card */}
        <Card className="bg-white/5 border-white/10">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[16px] text-foreground">
                  {t("conversion.rfqLog")}
                </CardTitle>
                <CardDescription>{t("conversion.rfqLog.sub")}</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => setIsComparingRfqs(true)}
                  className="border-white/10 hover:bg-white/10 text-foreground flex items-center gap-2 h-9 px-4 rounded-lg font-medium text-[13px] transition duration-200"
                >
                  <BarChart3 className="h-4 w-4 text-blue-400" />
                  Comparar Ofertas
                </Button>
                <Button
                  onClick={() => setIsCreatingRfq(true)}
                  className="bg-primary hover:bg-primary/95 text-white flex items-center gap-2 h-9 px-4 rounded-lg font-medium text-[13px] transition duration-200"
                >
                  <Plus className="h-4 w-4" />
                  {t("conversion.create.btn")}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-border hover:bg-transparent">
                    {/* ID COLUMN */}
                    <TableHead className="h-10 align-middle border-none">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {t("conversion.col.id")}
                        </span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-5 w-5 rounded-sm hover:bg-muted/50 ${filterId ? "text-primary" : "text-muted-foreground/30 hover:text-foreground"}`}
                            >
                              <Filter className="h-[10px] w-[10px]" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-56 p-2 bg-background border-border shadow-md"
                            align="start"
                          >
                            <Input
                              placeholder={t("conversion.search.id")}
                              value={filterId}
                              onChange={(e) => setFilterId(e.target.value)}
                              className="h-8 text-xs bg-muted/30 border-transparent focus-visible:ring-1 focus-visible:ring-primary"
                            />
                            {filterId && (
                              <Button
                                onClick={() => setFilterId("")}
                                size="sm"
                                variant="ghost"
                                className="mt-1.5 text-[10px] h-6 w-full justify-start text-muted-foreground hover:text-foreground"
                              >
                                {t("conversion.filter.clear")}
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* PROJECT COLUMN */}
                    <TableHead className="h-10 align-middle border-none">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {t("conversion.col.project")}
                        </span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-5 w-5 rounded-sm hover:bg-muted/50 ${filterProject ? "text-primary" : "text-muted-foreground/30 hover:text-foreground"}`}
                            >
                              <Filter className="h-[10px] w-[10px]" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-56 p-2 bg-background border-border shadow-md"
                            align="start"
                          >
                            <Input
                              placeholder={t("conversion.filter.project")}
                              value={filterProject}
                              onChange={(e) => setFilterProject(e.target.value)}
                              className="h-8 text-xs bg-muted/30 border-transparent focus-visible:ring-1 focus-visible:ring-primary"
                            />
                            {filterProject && (
                              <Button
                                onClick={() => setFilterProject("")}
                                size="sm"
                                variant="ghost"
                                className="mt-1.5 text-[10px] h-6 w-full justify-start text-muted-foreground hover:text-foreground"
                              >
                                {t("conversion.filter.clear")}
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* MANUFACTURER COLUMN */}
                    <TableHead className="h-10 align-middle border-none">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {t("conversion.col.manufacturer")}
                        </span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-5 w-5 rounded-sm hover:bg-muted/50 ${filterManufacturer ? "text-primary" : "text-muted-foreground/30 hover:text-foreground"}`}
                            >
                              <Filter className="h-[10px] w-[10px]" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-56 p-2 bg-background border-border shadow-md"
                            align="start"
                          >
                            <Input
                              placeholder={t("conversion.filter.manufacturer")}
                              value={filterManufacturer}
                              onChange={(e) => setFilterManufacturer(e.target.value)}
                              className="h-8 text-xs bg-muted/30 border-transparent focus-visible:ring-1 focus-visible:ring-primary"
                            />
                            {filterManufacturer && (
                              <Button
                                onClick={() => setFilterManufacturer("")}
                                size="sm"
                                variant="ghost"
                                className="mt-1.5 text-[10px] h-6 w-full justify-start text-muted-foreground hover:text-foreground"
                              >
                                {t("conversion.filter.clear")}
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* QUANTITY COLUMN */}
                    <TableHead className="h-10 align-middle border-none">
                      <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        {t("conversion.col.qty")}
                      </span>
                    </TableHead>

                    {/* DATE COLUMN */}
                    <TableHead className="h-10 align-middle border-none">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {t("conversion.col.date")}
                        </span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-5 w-5 rounded-sm hover:bg-muted/50 ${filterDate ? "text-primary" : "text-muted-foreground/30 hover:text-foreground"}`}
                            >
                              <Filter className="h-[10px] w-[10px]" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-56 p-2 bg-background border-border shadow-md"
                            align="start"
                          >
                            <Input
                              type="text"
                              placeholder="DD/MM/YY"
                              value={filterDate}
                              onChange={(e) => setFilterDate(e.target.value)}
                              className="h-8 text-xs bg-muted/30 border-transparent focus-visible:ring-1 focus-visible:ring-primary"
                            />
                            {filterDate && (
                              <Button
                                onClick={() => setFilterDate("")}
                                size="sm"
                                variant="ghost"
                                className="mt-1.5 text-[10px] h-6 w-full justify-start text-muted-foreground hover:text-foreground"
                              >
                                {t("conversion.filter.clear")}
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* CAPABLE COLUMN */}
                    <TableHead className="h-10 align-middle border-none">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {t("conversion.col.capable")}
                        </span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-5 w-5 rounded-sm hover:bg-muted/50 ${filterCapable !== "all" ? "text-primary" : "text-muted-foreground/30 hover:text-foreground"}`}
                            >
                              <Filter className="h-[10px] w-[10px]" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-48 p-2 bg-background border-border shadow-md"
                            align="start"
                          >
                            <select
                              value={filterCapable}
                              onChange={(e) => setFilterCapable(e.target.value)}
                              className="w-full h-8 text-xs bg-muted/30 rounded-md border-transparent text-foreground px-2 focus:ring-1 focus:ring-primary transition-all cursor-pointer"
                            >
                              <option value="all">{t("conversion.opt.all")}</option>
                              <option value="yes">{t("conversion.opt.yes")}</option>
                              <option value="no">{t("conversion.opt.no")}</option>
                              <option value="pending">{t("conversion.opt.pending")}</option>
                            </select>
                            {filterCapable !== "all" && (
                              <Button
                                onClick={() => setFilterCapable("all")}
                                size="sm"
                                variant="ghost"
                                className="mt-1.5 text-[10px] h-6 w-full justify-start text-muted-foreground hover:text-foreground"
                              >
                                {t("conversion.filter.clear")}
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* STATUS COLUMN */}
                    <TableHead className="h-10 align-middle border-none">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {t("conversion.col.status")}
                        </span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-5 w-5 rounded-sm hover:bg-muted/50 ${filterStatus !== "all" ? "text-primary" : "text-muted-foreground/30 hover:text-foreground"}`}
                            >
                              <Filter className="h-[10px] w-[10px]" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-48 p-2 bg-background border-border shadow-md"
                            align="start"
                          >
                            <select
                              value={filterStatus}
                              onChange={(e) => setFilterStatus(e.target.value)}
                              className="w-full h-8 text-xs bg-muted/30 rounded-md border-transparent text-foreground px-2 focus:ring-1 focus:ring-primary transition-all cursor-pointer"
                            >
                              <option value="all">{t("conversion.opt.all")}</option>
                              <option value="Adjudicado">{t("conversion.status.awarded")}</option>
                              <option value="Cotizado">{t("conversion.status.quoted")}</option>
                              <option value="Pendiente">{t("conversion.status.pending")}</option>
                              <option value="No Asignado">
                                {t("conversion.status.unassigned")}
                              </option>
                              <option value="Rechazado">{t("conversion.status.rejected")}</option>
                              <option value="En Re-negociación">
                                {t("conversion.status.renegotiating")}
                              </option>
                            </select>
                            {filterStatus !== "all" && (
                              <Button
                                onClick={() => setFilterStatus("all")}
                                size="sm"
                                variant="ghost"
                                className="mt-1.5 text-[10px] h-6 w-full justify-start text-muted-foreground hover:text-foreground"
                              >
                                {t("conversion.filter.clear")}
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>
                    {/* ACTIONS COLUMN */}
                    <TableHead className="w-12 border-none"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(() => {
                    const projectGroups = filteredRfqs.reduce(
                      (acc, rfq) => {
                        if (!acc[rfq.project]) acc[rfq.project] = [];
                        acc[rfq.project].push(rfq);
                        return acc;
                      },
                      {} as Record<string, any[]>,
                    );

                    return Object.entries(projectGroups).map(([projectName, groupRfqs]) => {
                      const proj = projectsDB.find((p) => p.name === projectName);
                      const totalQty =
                        proj?.qty || groupRfqs.reduce((max, r) => Math.max(max, r.qty), 0);
                      const awardedQty = groupRfqs
                        .filter((r) => r.status === "Adjudicado")
                        .reduce((sum, r) => sum + r.qty, 0);
                      const isExpanded = expandedProjects[projectName];

                      const hasPending = groupRfqs.some((r) => r.status === "Pendiente");
                      const hasReview = groupRfqs.some((r) => r.status === "En Revisión");
                      const isFullyAwarded = awardedQty >= totalQty && totalQty > 0;

                      return (
                        <Fragment key={projectName}>
                          {/* MASTER ROW */}
                          <TableRow
                            onClick={() =>
                              setExpandedProjects((prev) => ({
                                ...prev,
                                [projectName]: !prev[projectName],
                              }))
                            }
                            className="cursor-pointer border-b border-border hover:bg-muted/20 bg-muted/5 transition-colors group"
                          >
                            <TableCell className="w-12 text-center text-muted-foreground">
                              <div className="flex justify-center transition-transform duration-200">
                                {isExpanded ? "▼" : "▶"}
                              </div>
                            </TableCell>
                            <TableCell colSpan={2} className="font-bold text-foreground text-sm">
                              {projectName}
                              <span className="ml-3 text-xs font-normal text-muted-foreground bg-background px-2 py-0.5 rounded-full border border-border">
                                {groupRfqs.length} {t("conversion.rfqs.offers")}
                              </span>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={isFullyAwarded ? "default" : "outline"}
                                className={
                                  isFullyAwarded
                                    ? "bg-emerald-600"
                                    : "bg-primary/5 text-primary border-primary/20"
                                }
                              >
                                {awardedQty} / {totalQty} {t("conversion.rfqs.towersAwarded")}
                              </Badge>
                            </TableCell>
                            <TableCell colSpan={2}>
                              <div className="flex gap-2">
                                {hasPending && (
                                  <Badge
                                    variant="outline"
                                    className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20 text-[10px]"
                                  >
                                    {t("conversion.rfqs.waitingSupplier")}
                                  </Badge>
                                )}
                                {hasReview && (
                                  <Badge
                                    variant="outline"
                                    className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[10px]"
                                  >
                                    {t("conversion.rfqs.needsReview")}
                                  </Badge>
                                )}
                                {isFullyAwarded && (
                                  <Badge
                                    variant="outline"
                                    className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[10px]"
                                  >
                                    {t("conversion.rfqs.closed")}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="text-right pr-4">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="opacity-0 group-hover:opacity-100 h-7 text-xs"
                              >
                                {isExpanded
                                  ? t("conversion.rfqs.hideDetails")
                                  : t("conversion.rfqs.viewOffers")}
                              </Button>
                            </TableCell>
                          </TableRow>

                          {/* SUB ROWS (SUPPLIERS) */}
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
                                  className="cursor-pointer border-b border-border/50 hover:bg-muted/10 bg-background/50 group"
                                >
                                  <TableCell className="pl-8 text-xs font-mono text-muted-foreground">
                                    {rfq.id.slice(0, 8)}
                                  </TableCell>
                                  <TableCell></TableCell>
                                  <TableCell className="text-foreground pl-4 font-medium flex items-center gap-2">
                                    <div className="w-1.5 h-1.5 rounded-full bg-primary/50"></div>
                                    {rfq.manufacturer}
                                  </TableCell>
                                  <TableCell className="text-foreground">
                                    <Badge
                                      variant="outline"
                                      className="font-mono bg-background text-muted-foreground border-border"
                                    >
                                      {rfq.qty}
                                    </Badge>
                                  </TableCell>
                                  <TableCell>
                                    <div className="flex flex-col">
                                      <span className="text-[12px] text-foreground/80">
                                        {rfq.date.includes("-")
                                          ? rfq.date.split("-").reverse().join("/")
                                          : rfq.date}
                                      </span>
                                      <span
                                        className={`text-[10px] font-medium mt-0.5 ${rfq.status === "Pendiente" ? "text-yellow-500" : "text-muted-foreground"}`}
                                      >
                                        {days} días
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
                                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium tracking-wide">
                                        Cotizado
                                      </span>
                                    )}
                                    {rfq.status === "En Revisión" && (
                                      <span className="text-xs text-blue-600 dark:text-blue-400 font-medium tracking-wide">
                                        En Revisión
                                      </span>
                                    )}
                                    {rfq.status === "Adjudicado" && (
                                      <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded tracking-wide">
                                        Adjudicado
                                      </span>
                                    )}
                                    {rfq.status === "Pendiente" && (
                                      <span className="text-xs text-yellow-600 dark:text-yellow-500 font-medium tracking-wide">
                                        Pendiente
                                      </span>
                                    )}
                                    {rfq.status === "Rechazado" && (
                                      <span className="text-xs text-red-600 dark:text-red-400 font-medium tracking-wide">
                                        Rechazado
                                      </span>
                                    )}
                                    {rfq.status === "No Asignado" && (
                                      <span className="text-xs text-muted-foreground font-medium tracking-wide">
                                        No Asignado
                                      </span>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right">
                                    <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                                      <Button
                                        variant="ghost"
                                        size="icon"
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
                                        className="h-8 w-8 text-muted-foreground hover:text-blue-400 hover:bg-blue-500/10 transition-colors mr-1"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          if (
                                            window.confirm(
                                              "¿Estás seguro de que deseas eliminar este RFQ permanentemente?",
                                            )
                                          ) {
                                            try {
                                              await deleteConversionRfq({
                                                data: { rfqId: rfq.id },
                                              });
                                              setRfqs(rfqs.filter((r) => r.id !== rfq.id));
                                            } catch (err) {
                                              alert("Hubo un error al eliminar el RFQ.");
                                            }
                                          }
                                        }}
                                        className="h-8 w-8 text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                        </Fragment>
                      );
                    });
                  })()}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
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
                      Capacidad Remanente (%)
                    </TableHead>
                    <TableHead className="font-semibold text-muted-foreground">
                      Secciones (Asignadas / Totales)
                    </TableHead>
                    <TableHead className="font-semibold text-muted-foreground">
                      {t("conversion.cap.col.models")}
                    </TableHead>
                    <TableHead className="font-semibold text-muted-foreground text-right">
                      Acciones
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
                      <span className="text-emerald-400 font-semibold text-sm">Cotizado</span>
                    )}
                    {selectedRfq.status === "Pendiente" && (
                      <span className="text-yellow-500 font-semibold text-sm">Pendiente</span>
                    )}
                    {selectedRfq.status === "En Re-negociación" && (
                      <span className="text-blue-400 font-semibold text-sm">En Re-negociación</span>
                    )}
                    {selectedRfq.status === "Rechazado" && (
                      <span className="text-red-400 font-semibold text-sm">
                        Rechazado -{" "}
                        {selectedRfq.rejectionReason
                          ? t(`conversion.reason.${selectedRfq.rejectionReason}` as any)
                          : ""}
                      </span>
                    )}
                    {selectedRfq.status === "No Asignado" && (
                      <span className="text-gray-400 font-semibold text-sm">
                        No Asignado - Capacidad completada por otros postores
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
                      El fabricante ha rechazado participar en esta cotización argumentando:{" "}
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
                  Materiales a Suministrar (BOM)
                </h3>
                <div className="border border-border rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="text-xs font-semibold text-muted-foreground">
                          Componente
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground">
                          Cantidad / Unidades
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right">
                          Precio Unit. (€)
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right">
                          Precio Total (€)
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
                          steel: "Acero",
                          flanges: "Bridas",
                          doorframes: "Marcos de Puerta",
                          internals: "Componentes Internos",
                          extra: "Ítems Adicionales",
                        };

                        return (
                          <Fragment key={category}>
                            <TableRow className="bg-muted/30">
                              <TableCell
                                colSpan={4}
                                className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider"
                              >
                                {titleMap[category]}
                              </TableCell>
                            </TableRow>
                            {items.map((item: any) => {
                              let displayUnitPrice = item.unitPrice;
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

                              const displayTotal = (item.qty || 0) * (displayUnitPrice || 0);

                              return (
                                <TableRow
                                  key={item.id}
                                  className="hover:bg-transparent border-b border-border/50"
                                >
                                  <TableCell className="text-xs font-medium text-foreground">
                                    {item.name}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground">
                                    {item.qty}
                                  </TableCell>
                                  <TableCell className="text-xs text-muted-foreground text-right">
                                    {isLive && (
                                      <Activity
                                        className="inline-block w-3 h-3 text-emerald-400 mr-1"
                                        title="Live Contract Price"
                                      />
                                    )}
                                    {displayUnitPrice
                                      ? `${getCurrencySymbol(item.currency || "EUR")} ${displayUnitPrice.toLocaleString()}`
                                      : "-"}
                                  </TableCell>
                                  <TableCell className="text-xs font-medium text-foreground text-right">
                                    {displayTotal
                                      ? `${getCurrencySymbol(item.currency || "EUR")} ${displayTotal.toLocaleString()}`
                                      : "-"}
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
                            colSpan={4}
                            className="text-xs text-muted-foreground text-center"
                          >
                            BOM antiguo (sin detalles dinámicos)
                          </TableCell>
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
                    <span className="text-xs text-muted-foreground">
                      {t("conversion.detail.steelProvider")}
                    </span>
                    <select
                      defaultValue={selectedRfq.steelProvider || "ArcelorMittal"}
                      className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
                    >
                      {steelProvidersDB.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">
                      {t("conversion.detail.steelContract")}
                    </span>
                    <select
                      defaultValue={selectedRfq.steelContract || "CTR-2024-899-AM"}
                      className="w-full h-8 text-xs bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary"
                    >
                      {/* Active contracts filtered by the selected provider */}
                      {steelContractsDB
                        .filter(
                          (c) =>
                            c.status === "active" &&
                            (selectedRfq.steelProvider
                              ? c.supplierName === selectedRfq.steelProvider
                              : true),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.id}
                          </option>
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
                        <TableHead className="text-xs font-semibold text-muted-foreground">
                          Concepto a Cotizar por el Torrero
                        </TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right">
                          Cotización
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedRfq.conversionItems?.length ? (
                        (() => {
                          const groups: Record<string, any[]> = {};
                          selectedRfq.conversionItems.forEach((item: any) => {
                            const parts = item.name.split(": ");
                            const category = parts.length > 1 ? parts[0] : "Otros";
                            const cleanName =
                              parts.length > 1 ? parts.slice(1).join(": ") : item.name;
                            if (!groups[category]) groups[category] = [];
                            groups[category].push({ ...item, cleanName });
                          });

                          return Object.entries(groups).map(([category, items]) => (
                            <Fragment key={category}>
                              <TableRow className="bg-muted/30">
                                <TableCell
                                  colSpan={2}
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
                                  <TableCell className="text-right">
                                    <Input
                                      type="number"
                                      disabled={true}
                                      value={item.cost || ""}
                                      placeholder={
                                        selectedRfq.status === "Pendiente"
                                          ? "Esperando proveedor..."
                                          : "Costo"
                                      }
                                      className="h-7 w-32 text-xs text-right border-border bg-muted/50 text-foreground ml-auto disabled:opacity-75"
                                    />
                                  </TableCell>
                                </TableRow>
                              ))}
                            </Fragment>
                          ));
                        })()
                      ) : (
                        <TableRow className="hover:bg-transparent border-b border-border/50">
                          <TableCell
                            colSpan={2}
                            className="text-xs text-muted-foreground text-center"
                          >
                            Desglose antiguo (sin detalles dinámicos)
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
                  Historial de Actividad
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
                      No hay historial registrado para esta cotización.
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
                      onClick={() => setIsSimulatingPortal(true)}
                      className="bg-amber-600 hover:bg-amber-700 text-white text-xs h-9 px-4 rounded-lg flex items-center gap-2"
                    >
                      <Activity className="h-4 w-4" />
                      Simular Portal Proveedor
                    </Button>
                    <Button
                      onClick={() => setIsSendingEmail(true)}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-9 px-4 rounded-lg flex items-center gap-2"
                    >
                      <Mail className="h-4 w-4" />
                      Enviar Enlace Mágico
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
                    Aprobar Cotización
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
            <SheetTitle className="text-foreground">Portal del Proveedor (Simulador)</SheetTitle>
            <SheetDescription className="text-muted-foreground">
              Estás simulando la vista que tiene el torrero al abrir el enlace enviado por Nordex.
            </SheetDescription>
          </SheetHeader>
          {selectedRfq && (
            <div className="space-y-4">
              <div className="p-4 bg-muted/50 rounded-xl border border-border">
                <h3 className="text-sm font-semibold mb-2">
                  Completar Cotización para {selectedRfq.project}
                </h3>
                <p className="text-xs text-muted-foreground mb-4">
                  Por favor, ingresa tus costos para cada concepto.
                </p>

                <div className="space-y-3">
                  {selectedRfq.conversionItems?.map((item) => (
                    <div key={item.id} className="flex items-center justify-between">
                      <span className="text-xs">{item.name}</span>
                      <Input
                        type="number"
                        placeholder="Coste €"
                        className="w-32 h-8 text-xs text-right"
                        value={portalInputs[item.id] || ""}
                        onChange={(e) =>
                          setPortalInputs({ ...portalInputs, [item.id]: Number(e.target.value) })
                        }
                      />
                    </div>
                  ))}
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
                      "Por favor, completa todos los campos de cotización con valores válidos antes de enviar.",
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
                  setRfqs(
                    rfqs.map((r) =>
                      r.id === selectedRfq.id
                        ? {
                            ...r,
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
              Enviar Cotización a Nordex
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* DIALOG: SEND EMAIL MAGIC LINK */}
      <Dialog open={isSendingEmail} onOpenChange={setIsSendingEmail}>
        <DialogContent className="sm:max-w-md bg-background border-border text-foreground z-[200]">
          <DialogHeader>
            <DialogTitle>Enviar Enlace Mágico a {selectedRfq?.manufacturerName}</DialogTitle>
            <DialogDescription>
              Se enviará un correo electrónico al proveedor con un enlace seguro y único para que
              cotice el RFQ <strong>{selectedRfq?.id}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Correo Electrónico del Proveedor
              </label>
              <Input
                type="email"
                placeholder="ventas@proveedor.com"
                value={emailSupplier}
                onChange={(e) => setEmailSupplier(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Días de Validez del Enlace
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
                      "¡Correo simulado enviado exitosamente!\nRevisa la consola (o F12) para ver el Preview URL de Ethereal.\nURL: " +
                        res.previewUrl,
                    );
                  } else {
                    alert("¡Enviado exitosamente!");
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
              postor. Los valores más baratos se resaltan en verde y los más caros en rojo.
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
                      No hay RFQs cotizadas para este proyecto. (O la adjudicación ya fue
                      completada)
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
                                      ★ Más Económico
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
                            Conversión y Logística Cotizada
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
                              name: "Mano de Obra (Corte & Preparación)",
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
                              name: "Calidad y Logística",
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
                                          "Este proyecto ya ha sido adjudicado en su totalidad.",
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
                                  Adjudicar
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
                {projectsDB.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Incomplete warning panel */}
            {incompleteProjectWarning && (
              <div className="p-4 rounded-xl bg-yellow-950/20 border border-yellow-500/20 space-y-3">
                <div className="flex gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-500 shrink-0" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-yellow-400">
                      ⚠️ ¡Atención! Este proyecto está incompleto
                    </div>
                    <p className="text-xs text-yellow-200/80">
                      Falta definir la siguiente información técnica o de costes:{" "}
                      <strong>{incompleteProjectWarning}</strong>. No es posible pre-cargarla.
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
                    {reminderSent ? "✅ ¡Recordatorio Enviado!" : "Enviar Recordatorio al Dept."}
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
              <div className="flex items-center justify-between">
                <label className="text-xs text-muted-foreground">
                  {t("conversion.col.manufacturer")}s (Solo activos)
                </label>
                {newRfqModel && (
                  <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full border border-border">
                    Requisito Master Schedule:{" "}
                    <span className="font-semibold text-primary">{newRfqModel}</span>
                  </span>
                )}
              </div>
              <div className="p-3 bg-muted/50 border border-border rounded-xl space-y-2 max-h-36 overflow-y-auto">
                {manufacturers
                  .filter((m) => m.active)
                  .map((m) => {
                    const cap = capabilities.find((c) => c.manufacturerId === m.id);
                    // Default to capable if no cap found or no model selected yet
                    const isCapable =
                      !newRfqModel || (cap && cap.supportedModels.includes(newRfqModel));

                    return (
                      <label
                        key={m.id}
                        className={`flex items-center justify-between text-xs cursor-pointer ${
                          isCapable
                            ? "text-muted-foreground hover:text-foreground"
                            : "text-muted-foreground/40 cursor-not-allowed"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={!isCapable}
                            checked={newRfqManufacturers.includes(m.name)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setNewRfqManufacturers([...newRfqManufacturers, m.name]);
                              } else {
                                setNewRfqManufacturers(
                                  newRfqManufacturers.filter((name) => name !== m.name),
                                );
                              }
                            }}
                            className="rounded border-border bg-muted text-primary focus:ring-primary disabled:opacity-50"
                          />
                          <span>
                            {m.name} <span className="text-[10px] opacity-70">({m.region})</span>
                          </span>
                        </div>

                        {!isCapable && (
                          <span className="text-[9px] font-medium px-1.5 py-0.5 rounded-sm bg-red-500/10 text-red-500 border border-red-500/20">
                            Sin Capacidad
                          </span>
                        )}
                      </label>
                    );
                  })}
              </div>
            </div>

            {/* 3. STEEL PROVIDER SELECT */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs text-muted-foreground">
                  {t("conversion.detail.steelProvider")}
                </label>
                {newRfqProjectName && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isSteelLocked) {
                        if (
                          window.confirm(
                            "⚠️ ¿Estás seguro de querer sobreescribir el proveedor de acero asignado por defecto a este proyecto?",
                          )
                        ) {
                          setIsSteelLocked(false);
                        }
                      } else {
                        setIsSteelLocked(true);
                      }
                    }}
                    className={`flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded transition-colors ${
                      isSteelLocked
                        ? "text-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
                        : "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20"
                    }`}
                  >
                    {isSteelLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    {isSteelLocked ? "Desbloquear" : "Bloqueado"}
                  </button>
                )}
              </div>
              <select
                required
                disabled={isSteelLocked && !!newRfqProjectName}
                value={newRfqProvider}
                onChange={(e) => {
                  setNewRfqProvider(e.target.value);
                  setNewRfqContract(""); // reset contract
                }}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
              >
                <option value="">-- Seleccionar Proveedor --</option>
                {steelProvidersDB.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. STEEL CONTRACT SELECT */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">
                {t("conversion.detail.steelContract")} (Solo activos de este proveedor)
              </label>
              <select
                required
                disabled={isSteelLocked && !!newRfqProjectName}
                value={newRfqContract}
                onChange={(e) => setNewRfqContract(e.target.value)}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
              >
                <option value="">-- Seleccionar Contrato --</option>
                {filteredContracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contractName}
                  </option>
                ))}
                <option value="SPOT">SPOT</option>
              </select>
            </div>

            {/* 4b. FLANGES CONTRACT SELECT */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs text-muted-foreground">
                  {t("conversion.detail.flangesContract")} (Asignados por Compras)
                </label>
                {newRfqProjectName && (
                  <button
                    type="button"
                    onClick={() => {
                      if (isFlangesLocked) {
                        if (
                          window.confirm(
                            "⚠️ ¿Estás seguro de querer sobreescribir el contrato de bridas asignado por defecto a este proyecto?",
                          )
                        ) {
                          setIsFlangesLocked(false);
                        }
                      } else {
                        setIsFlangesLocked(true);
                      }
                    }}
                    className={`flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded transition-colors ${
                      isFlangesLocked
                        ? "text-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
                        : "text-emerald-500 bg-emerald-500/10 hover:bg-emerald-500/20"
                    }`}
                  >
                    {isFlangesLocked ? (
                      <Lock className="h-3 w-3" />
                    ) : (
                      <Unlock className="h-3 w-3" />
                    )}
                    {isFlangesLocked ? "Desbloquear" : "Bloqueado"}
                  </button>
                )}
              </div>
              <select
                required
                disabled={isFlangesLocked && !!newRfqProjectName}
                value={newRfqFlangesContract}
                onChange={(e) => setNewRfqFlangesContract(e.target.value)}
                className="w-full h-9 bg-background rounded-md border border-border text-foreground px-2 focus:ring-primary disabled:opacity-50 disabled:bg-muted"
              >
                <option value="">-- Seleccionar Contrato de Bridas --</option>
                {projectsDB
                  .find((p) => p.name === newRfqProjectName)
                  ?.flangesAssignments?.map((a: any) => (
                    <option key={a.contractId} value={a.contractId}>
                      {a.contractId}
                    </option>
                  ))}
                <option value="SPOT">SPOT</option>
              </select>
            </div>

            {/* 5. DYNAMIC PRE-LOADED/EDITABLE DETAILS */}
            <div className="space-y-6 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Materiales a Suministrar (BOM)
                </h4>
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
                  <Plus className="h-3 w-3 mr-1" /> Ítem Adicional
                </Button>
              </div>
              <div className="border border-border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-b border-border hover:bg-transparent">
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground min-w-[250px]">
                        Componente
                      </TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-24">
                        Cant.
                      </TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-32 text-right">
                        Precio Unit. (€)
                      </TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-32 text-right">
                        Total (€)
                      </TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {newRfqBOM.length === 0 && (
                      <TableRow className="border-b border-border/50 hover:bg-transparent">
                        <TableCell
                          colSpan={5}
                          className="text-center text-xs text-muted-foreground h-12"
                        >
                          Selecciona un proyecto para precargar el BOM
                        </TableCell>
                      </TableRow>
                    )}

                    {["steel", "flanges", "doorframes", "internals", "extra"].map((category) => {
                      const items = newRfqBOM.filter((i: any) => i.type === category);
                      if (items.length === 0) return null;

                      const titleMap: Record<string, string> = {
                        steel: "Acero",
                        flanges: "Bridas",
                        doorframes: "Marcos de Puerta",
                        internals: "Componentes Internos",
                        extra: "Ítems Adicionales",
                      };

                      return (
                        <Fragment key={category}>
                          <TableRow className="bg-muted/30">
                            <TableCell
                              colSpan={5}
                              className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider"
                            >
                              {titleMap[category]}
                            </TableCell>
                          </TableRow>
                          {items.map((item: any) => {
                            const idx = newRfqBOM.findIndex((i) => i.id === item.id);
                            return (
                              <TableRow
                                key={item.id}
                                className="border-b border-border/50 hover:bg-transparent"
                              >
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
                                      newBom[idx].totalPrice =
                                        newQty * Number(newBom[idx].unitPrice || 0);
                                      setNewRfqBOM(newBom);
                                    }}
                                    className="h-8 text-xs border-border bg-muted/50 text-foreground text-center"
                                  />
                                </TableCell>
                                <TableCell className="p-2">
                                  <div className="relative flex items-center">
                                    <span className="absolute left-3 text-xs text-muted-foreground">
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
                                      className="h-8 text-xs border-border bg-muted/50 text-foreground w-full text-right pl-6"
                                    />
                                  </div>
                                </TableCell>
                                <TableCell className="p-2 text-right align-middle text-xs font-semibold text-foreground">
                                  {item.totalPrice
                                    ? `${getCurrencySymbol(item.currency || "EUR")} ${item.totalPrice.toLocaleString()}`
                                    : `${getCurrencySymbol(item.currency || "EUR")} 0`}
                                </TableCell>
                                <TableCell className="p-2 text-center">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() =>
                                      setNewRfqBOM(newRfqBOM.filter((i) => i.id !== item.id))
                                    }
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
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Desglose de Cotización de Conversión
                </h4>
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
                  <Plus className="h-3 w-3 mr-1" /> Ítem Adicional
                </Button>
              </div>
              <div className="border border-border rounded-lg overflow-hidden">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-b border-border hover:bg-transparent">
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground">
                        Concepto a Cotizar por el Torrero
                      </TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-32 text-right">
                        Cotización (€)
                      </TableHead>
                      <TableHead className="h-8 text-xs font-semibold text-muted-foreground w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {newRfqConversionItems.length === 0 && (
                      <TableRow className="border-b border-border/50 hover:bg-transparent">
                        <TableCell
                          colSpan={3}
                          className="text-center text-xs text-muted-foreground h-12"
                        >
                          Selecciona un proyecto para cargar el desglose
                        </TableCell>
                      </TableRow>
                    )}

                    {(() => {
                      const groups: Record<
                        string,
                        { idx: number; item: any; cleanName: string }[]
                      > = {};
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
                            <TableCell
                              colSpan={3}
                              className="py-1 px-4 text-xs font-semibold text-primary uppercase tracking-wider"
                            >
                              {category}
                            </TableCell>
                          </TableRow>
                          {items.map(({ idx, item, cleanName }) => (
                            <TableRow
                              key={item.id}
                              className="border-b border-border/50 hover:bg-transparent"
                            >
                              <TableCell className="p-2">
                                <Input
                                  value={cleanName}
                                  onChange={(e) => {
                                    const newItems = [...newRfqConversionItems];
                                    const newVal = e.target.value;
                                    newItems[idx].name =
                                      category !== "Otros" ? `${category}: ${newVal}` : newVal;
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
                                  onClick={() =>
                                    setNewRfqConversionItems(
                                      newRfqConversionItems.filter((i) => i.id !== item.id),
                                    )
                                  }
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
              <Button type="submit" className="bg-primary hover:bg-primary/90 text-foreground">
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
              Configura los límites de capacidad en tramos y los modelos homologados para el
              fabricante.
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
                <option value="">-- Seleccionar Fabricante --</option>
                {manufacturers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">
                Capacidad Total (Secciones de Torre)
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
                Secciones Asignadas Actualmente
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
                Modelos de Torre Homologados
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
                  Añadir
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
              <Button type="submit" className="bg-primary hover:bg-primary/90 text-white">
                Guardar Limitaciones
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
              Confirma la cantidad de torres que deseas adjudicarle a{" "}
              <strong>{splitAwardTarget?.manuName}</strong> para el proyecto{" "}
              <strong>{splitAwardTarget?.projName}</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="flex justify-between items-center bg-muted/30 p-3 rounded-lg border border-border">
              <span className="text-sm font-medium text-muted-foreground">Torres Pendientes:</span>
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
                    if (splitAwardQty > free) {
                      if (
                        !window.confirm(
                          `⚠️ ALERTA DE SOBRECAPACIDAD ⚠️\n\nEstás adjudicando ${splitAwardQty} secciones, pero la fábrica solo tiene ${free} libres en su plan anual.\n\n¿Estás seguro de que deseas forzar la adjudicación y arriesgar retrasos?`,
                        )
                      ) {
                        return;
                      }
                    }
                  }
                }

                await handleAwardRfq(
                  splitAwardTarget.rfqId,
                  splitAwardTarget.projectRfqs,
                  splitAwardQty,
                );
              }}
              disabled={splitAwardQty < 1 || splitAwardQty > (splitAwardTarget?.maxQty || 0)}
            >
              Confirmar Adjudicación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG 7: EDIT RFQ */}
      <Dialog open={editRfqOpen} onOpenChange={setEditRfqOpen}>
        <DialogContent className="sm:max-w-[400px] bg-background border-border text-foreground z-[200]">
          <DialogHeader>
            <DialogTitle>Editar Estado y Cantidad</DialogTitle>
            <DialogDescription>
              Modifica manualmente el registro de esta cotización.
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
                    <label className="text-sm font-medium">Estado</label>
                    <select
                      className="w-full h-10 bg-background rounded-md border border-border text-foreground px-3 focus:ring-primary"
                      value={editRfqData.status}
                      onChange={(e) => setEditRfqData({ ...editRfqData, status: e.target.value })}
                    >
                      <option value="Pendiente">Pendiente</option>
                      <option value="En Revisión">En Revisión</option>
                      <option value="Cotizado">Cotizado</option>
                      <option value="Adjudicado">Adjudicado</option>
                      <option value="No Asignado">No Asignado</option>
                      <option value="Rechazado">Rechazado</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium flex justify-between">
                      <span>Cantidad de Torres</span>
                      <span className="text-muted-foreground text-[10px]">Máx: {maxAvailable}</span>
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
                        No puedes adjudicar {editRfqData.qty} torres. Solo quedan {maxAvailable}{" "}
                        disponibles.
                      </p>
                    )}
                  </div>
                  {requireJustification && (
                    <div className="space-y-2 p-3 bg-red-950/20 border border-red-500/30 rounded-lg">
                      <label className="text-sm font-medium text-red-400">
                        Justificación de Edición (Obligatorio)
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
                          ? "Este RFQ ya estaba adjudicado."
                          : isBackward
                            ? "Estás retrocediendo el estado de la negociación."
                            : "Estás reviviendo un RFQ de un estado terminal."}{" "}
                        El cambio quedará registrado en auditoría.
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
                  alert("Debes proporcionar una justificación obligatoria.");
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
              Guardar Cambios
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
