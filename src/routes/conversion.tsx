import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { toast } from "sonner";
import { useState, useEffect, lazy, Suspense, Fragment, useMemo, useCallback, useRef } from "react";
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
import { getConversionCapacities, updateConversionCapacity } from "@/functions/conversion-capacity";
import { getConversionProjects } from "@/functions/conversion-projects";
import { getSteelContracts, getAllocationRules as getSteelAllocationRules } from "@/functions/steel-contracts";
import { getFlangesContracts } from "@/functions/flanges-contracts";
import { getInternalsContracts, getInternalsAllocationRules } from "@/functions/internals-contracts";
import { getInternalsAssignmentCatalog } from "@/functions/internals-project-assignments";
import { getInternalsLogisticsContracts } from "@/functions/internals-logistics";
import { getComponentCatalog } from "@/functions/internals-catalog";
import { Tier2LeadTimePanel } from "@/components/conversion/Tier2LeadTimePanel";
import { getInternalsComponentDestination, INTERNALS_COMPONENTS } from "@/lib/types";
import {
  getConversionRfqs,
  createConversionRfq,
  submitRfqPortalQuote,
  updateRfqStatus,
  deleteConversionRfq,
  generateRfqToken,
  extendRfqValidity,
  getRfqAuditLogs,
  retrieveLatestRfqDrawings,
  getRfqQuoteVersions,
  getSubmittedQuotationsOverview,
  requestRevisedQuote,
} from "@/functions/conversion-rfqs";
import type { RfqQuotationVersionRecord } from "@/lib/rfq-quote-versions";
import {
  SubmittedQuotationsOverviewTable,
  RfqQuotationVersionsInspector,
} from "@/components/conversion/submitted-quotations-panel";
import {
  getCostDeviationsForContext,
  type CostDeviationRecord,
} from "@/functions/cost-deviations";
import {
  CostDeviationWorkflowCard,
  RequestCostDeviationDialog,
} from "@/components/conversion/cost-deviation-panel";
import { useRole } from "@/lib/role";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { notifyMissingDirectBuyPrices } from "@/functions/direct-buy-price-requests";
import {
  detectMissingDirectBuyPrices,
  recommendDirectBuySlaDays,
  type DirectBuySlaDays,
  type MissingDirectBuyModuleGap,
} from "@/lib/direct-buy-price-alerts";
import {
  computeDefaultGrossSteel,
  resolvePerModelNetSteelMt,
} from "@/lib/rfq-steel-tonnage";
import {
  getOverrideNotifications,
  finalizeRfqOverrides,
  reviewContractOverride,
  requestTowerLogisticsQuote,
  PAINTING_SYSTEMS_CATALOG,
} from "@/functions/conversion-governance";
import {
  formatContractSnapshotSummary,
  type OverrideComponentType,
} from "@/lib/rfq-override-helpers";
import {
  buildInternalsSummaryFields,
  isDetailedComponentBreakdown,
  normalizeRfqInternalsList,
  resolveTowerInternalsForRfq,
  summarizeRfqInternals,
  type RfqInternalsAllocationRecord,
} from "@/lib/conversion-internals-view";
import {
  evaluateQuoteValidity,
  formatIsoDateDmy,
} from "@/lib/quote-validity";
import { normalizeTcoPaintingSystem } from "@/lib/tco-painting-system";
import {
  COMPARE_STANDARD_CATEGORIES,
  computeCompareRfqMetrics,
  formatCostDelta,
} from "@/lib/conversion-compare";
import {
  summarizeAdditionalCosts,
  type AdditionalCostItem,
} from "@/lib/additional-costs";
import {
  formatDrawingEntryLabel,
  lookupDrawingInSnapshot,
  type DrawingSnapshotModelDiff,
  type RfqCatalogUpdateAlert,
  type RfqDrawingSnapshot,
  type TcoSnapshotFieldDiff,
} from "@/lib/rfq-snapshots";
import type {
  CatalogLogisticsAgreement,
  CatalogPricelistOption,
} from "@/lib/internals-assignment-engine";
import { RfqScheduleComparison } from "@/components/conversion/rfq-schedule-comparison";
import {
  dispatchTowerLogisticsRequest,
  getTowerLogisticsRequests,
  type DispatchTowerLogisticsResult,
  type TowerLogisticsRequestSummary,
} from "@/functions/logistics";
import {
  isLogisticsOnlyMode,
  normalizeBaseManufacturerNames,
  shouldDispatchLogisticsForRfq,
  validateTowerLogisticsRequest,
  type RfqDispatchMode,
} from "@/lib/rfq-dispatch-mode";
import {
  RfqDispatchModeSelector,
  TowerLogisticsConfirmDialog,
  TowerLogisticsRequestsPanel,
} from "@/components/conversion/tower-logistics-panel";
import {
  formatTowerLogDateDmy,
  resolveProjectTowerLogCost,
} from "@/lib/tower-log-cost";
import {
  hasScheduleDeviation,
  type SupplierScheduleProposal,
} from "@/lib/schedule-proposal";
import {
  getProjectTco,
  getTcoCatalogStats,
  type ProjectTcoRecord,
  type TcoCatalogStats,
} from "@/functions/tco";
import { getProjectCapaSchedule, type CapaProjectScheduleData, type WeeklyProductionEntry } from "@/functions/capa-planning";
import { TcoFullDocumentView } from "@/components/tco-full-document";
import { ConversionManufacturersTab } from "@/components/conversion/manufacturers-tab";
import { useI18n } from "@/lib/i18n";
import {
  getAllDischargePorts,
  registerNewDischargePort,
  type DischargePort,
  normalizePortName,
} from "@/lib/ports";
import {
  Anchor,
  MapPin,
  LayoutGrid,
  List,
  Ship,
  Check,
  ChevronsUpDown,
  CheckCircle2,
  XCircle,
  FileText,
  Calendar,
  Flag,
  Factory,
  Wrench,
  ClipboardList,
  ClipboardCheck,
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
  RefreshCw,
  Search,
  ChevronDown,
  ChevronRight,
  Layers,
  CircleDot,
  DoorClosed,
  Boxes,
  Truck,
  AlertCircle,
  Info,
  SlidersHorizontal,
  History,
  Download,
  Upload,
  Eye,
  Snowflake,
  Building2,
  User,
  ShieldCheck,
  RotateCcw,
  Bookmark,
  Play,
  Copy,
  ExternalLink,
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
  sapVendorNumber?: string;
  companyAddress?: string;
  facilitiesAddress?: string;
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

export interface InternalsAllocation extends RfqInternalsAllocationRecord {
  id: string;
  supplierName: string;
  contractId: string;
  packageCategory?: string;
  assignedQty?: number;
}

export interface CommodityContractAllocation {
  id: string;
  supplierName: string;
  contractId: string;
  allocatedQty: number; // Steel: Net tonnes (t). Flanges & Door Frames: Sets.
  portOfEntry?: string;
  exchangeRate?: number;
  logisticCost?: number;
  incoterm?: string;
  handlingFeeRate?: number;
  antiDumping?: number;
  tariff?: string;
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
  cost?: number;
  comments?: string | null;
  category?: string;
  sortOrder?: number;
}

interface Rfq {
  id: string;
  project: string;
  manufacturer: string;
  manufacturerId?: string;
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
  steelContracts?: CommodityContractAllocation[];
  flangesProvider?: string;
  flangesContract?: string;
  flangesContracts?: CommodityContractAllocation[];
  doorFramesProvider?: string;
  doorFramesContract?: string;
  doorFramesContracts?: CommodityContractAllocation[];
  internalsProvider?: string;
  internalsContract?: string;
  internalsContracts?: InternalsAllocation[];
  logisticsCostLadder?: number;
  logisticsCostPlatform?: number;
  logisticsCostLift?: number;
  handlingFeeRate?: number;
  handlingFeeAmount?: number;
  towerTransportCost?: number;
  destinationPort?: string;
  offeredIncoterm?: string;
  discountTerms?: string;
  hasDiscount?: boolean;
  paintingSystem?: string;
  partialScopeNotes?: string;
  steelPortOfEntry?: string;
  steelExchangeRate?: number;
  steelLogisticCost?: number;
  steelIncoterm?: string;
  steelHandlingFeeRate?: number;
  steelAntiDumping?: number;
  steelTariff?: string;
  flangesTariff?: string;
  flangesPortOfEntry?: string;
  flangesExchangeRate?: number;
  flangesLogisticCost?: number;
  flangesIncoterm?: string;
  flangesHandlingFeeRate?: number;
  flangesAntiDumping?: number;
  doorFramesTariff?: string;
  doorFramesPortOfEntry?: string;
  doorFramesExchangeRate?: number;
  doorFramesLogisticCost?: number;
  doorFramesIncoterm?: string;
  doorFramesHandlingFeeRate?: number;
  doorFramesAntiDumping?: number;
  doorFramesQuantity?: number;
  towerCost?: number;
  totalLandedCost?: number;
  sections?: string[];
  consolidatedBOM?: RfqItem[];
  conversionItems?: RfqConversionItem[];
  batchId?: string;
  variantLabel?: string;
  variantGroupId?: string;
  conversionContract?: string;
  conversionCurrency?: string;
  conversionTargetCurrency?: string;
  conversionExchangeRate?: number;
  prefillMatchTier?: string;
  prefillSourceRfqId?: string;
  prefillSourceProject?: string;
  prefillSourceDate?: string;
  accessToken?: string;
  tokenExpiresAt?: string;
  extensionRequestedAt?: string;
  extensionRequestedDays?: number;
  extensionRequestReason?: string;
  extensionRequestStatus?: string;
  dispatchedToEmail?: string;
  submittedAt?: string | null;
  quoteValidityDays?: number | null;
  quoteValidUntil?: string | null;
  additionalCosts?: AdditionalCostItem[];
  proposedSchedule?: SupplierScheduleProposal | null;
  tcoData?: ProjectTcoRecord | null;
  tcoSnapshot?: ProjectTcoRecord | null;
  drawingSnapshot?: RfqDrawingSnapshot | null;
  drawingSummary?: string | null;
  isSnapshotFrozen?: boolean;
  catalogUpdateAlert?: RfqCatalogUpdateAlert;
  quoteVersionCount?: number;
  includeLogistics?: boolean;
}

interface Project {
  name: string;
  model: string;
  qty: number;
  towers?: {
    model: string;
    count: number;
    netSteelPerTowerMt?: number;
    hasMtfSteelWeight?: boolean;
    components?: any[];
  }[];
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
  country?: string;
  installationCountry?: string;
  portOfDestination?: string;
  handlingFeeRate?: number;
  towerTransportCost?: number;
  paintingSystem?: string;
  towerManufacturer?: string;
  towerManufacturerCountry?: string;
  id?: string;
  assignedGsm?: string | null;
  gsmManualOverride?: boolean;
  isAwarded?: boolean;
  isActive?: boolean;
  capaStatus?: string;
  capaOrdered?: string | null;
  capaAwards?: string | null;
  drawingSnapshot?: RfqDrawingSnapshot | null;
  drawingSummary?: string | null;
  urgencyLevel?: string | null;
  firstExwDate?: string | null;
}

const getCurrencySymbol = (cur: string) => {
  if (cur === "USD") return "$";
  if (cur === "EUR") return "€";
  return cur;
};

// Initial Data Mock
export const BASE_CONVERSION_ITEMS = [
  "Material - Oil Platform",
  "Material - Heavy Boiling Area",
  "Material - Painting Area",
  "Material - Painting System",
  "Material - Welding Parts",
  "Labour - Cutting, Bevelling & Rolling",
  "Labour - Longitudinal welding",
  "Labour - Fit up and Circular Welding",
  "Labour - Internals Welding - Bushings and NC100/NC112 treatment",
  "Labour - Blasting and TSM",
  "Labour - Painting",
  "Labour - Mounting the tower interiors",
  "Labour - Final inspection",
  "Mark-up, Profit, Overheads",
];

export const CRA_FRAMEWORK_OPTIONS = [
  { id: "CRA-2026-HAIXIN-01", name: "CRA-2026-HAIXIN-01 (Haixin Tower 2026-2028 CRA)", supplierPattern: "haixin" },
  { id: "CRA-2026-WINDAR-01", name: "CRA-2026-WINDAR-01 (Windar Renovables 2026-2027 CRA)", supplierPattern: "windar" },
  { id: "CRA-2027-CSWIND-01", name: "CRA-2027-CSWIND-01 (CS Wind Framework CRA 2027)", supplierPattern: "cs wind" },
  { id: "CRA-2026-TITAN-01", name: "CRA-2026-TITAN-01 (Titan Wind Energy CRA 2026)", supplierPattern: "titan" },
  { id: "CRA-2026-GRI-01", name: "CRA-2026-GRI-01 (GRI Renewable Industries CRA)", supplierPattern: "gri" },
];

const initialCapabilities: Capability[] = [];

const initialRfqs: Rfq[] = [];

export const Route = createFileRoute("/conversion")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: search.tab as string | undefined,
    };
  },
  loader: async () => {
    const [
      dbManufacturers,
      allProjects,
      steelContractsDB,
      dbRfqs,
      allFlangesContracts,
      internalsContractsDB,
      dbOverrideNotifications,
      steelAllocationRulesDB,
      internalsAllocationRulesDB,
      dbCapacities,
      catalogRes,
      internalsAssignmentCatalogRes,
      internalsLogisticsFallbackDB,
    ] = await Promise.all([
      getConversionManufacturers().catch(() => []),
      getConversionProjects().catch(() => []),
      getSteelContracts().catch(() => []),
      getConversionRfqs().catch(() => []),
      getFlangesContracts().catch(() => []),
      getInternalsContracts().catch(() => []),
      getOverrideNotifications().catch(() => []),
      getSteelAllocationRules().catch(() => []),
      getInternalsAllocationRules().catch(() => []),
      getConversionCapacities().catch(() => []),
      getComponentCatalog().catch(() => ({ success: false, catalog: [] })),
      getInternalsAssignmentCatalog().catch(() => null),
      getInternalsLogisticsContracts().catch(() => []),
    ]);
    const flangesContractsDB = (allFlangesContracts || []).filter((c: any) => c.componentType !== "door_frames" && c.componentType !== "doorframes");
    const doorFramesContractsDB = (allFlangesContracts || []).filter((c: any) => c.componentType === "door_frames" || c.componentType === "doorframes");
    const internalsCatalog = (catalogRes && catalogRes.success && catalogRes.catalog) ? catalogRes.catalog : [];
    const internalsPricelistsDB = internalsAssignmentCatalogRes?.pricelists || [];
    const internalsLogisticsDB =
      internalsAssignmentCatalogRes?.logisticsAgreements && internalsAssignmentCatalogRes.logisticsAgreements.length > 0
        ? internalsAssignmentCatalogRes.logisticsAgreements
        : internalsLogisticsFallbackDB;
    return {
      dbManufacturers,
      allProjects,
      steelContractsDB,
      dbRfqs,
      flangesContractsDB,
      doorFramesContractsDB,
      internalsContractsDB,
      internalsCatalog,
      internalsPricelistsDB,
      internalsLogisticsDB,
      dbOverrideNotifications,
      steelAllocationRulesDB,
      internalsAllocationRulesDB,
      dbCapacities,
    };
  },
  component: ConversionLayout,
});

function ConversionLayout() {
  const location = useLocation();
  const isExactConversion = location.pathname.replace(/\/$/, "") === "/conversion";

  if (!isExactConversion) {
    return <Outlet />;
  }

  return <ConversionPage />;
}


// ============================================================
// MASTER QUALIFIED TOWER MANUFACTURERS (TMS) CATALOG
// Classified by Operating Region, Plant Facility & Marine Access
// ============================================================
export interface MasterTowerManufacturer {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  region: "Europe" | "Americas" | "APAC";
  flag: string;
  plantLocation: string;
  logisticsMode: "quay_port" | "overland_rail";
  portOrCorridor: string;
  monthlyCapacityWtg: number;
  maxDiameterM: number;
  platforms: string[];
  tcoApprovedCodes?: string[];
  notes?: string;
  active: boolean;
}

export function getCountryFlag(country?: string | null): string {
  if (!country) return "🌐";
  const c = country.toLowerCase().trim();
  if (c === "spain" || c === "es" || c === "españa") return "🇪🇸";
  if (c === "germany" || c === "de" || c === "alemania") return "🇩🇪";
  if (c === "portugal" || c === "pt") return "🇵🇹";
  if (c === "denmark" || c === "dk" || c === "dinamarca") return "🇩🇰";
  if (c === "turkey" || c === "tr" || c === "türkiye") return "🇹🇷";
  if (c === "poland" || c === "pl" || c === "polonia") return "🇵🇱";
  if (c === "brazil" || c === "br" || c === "brasil") return "🇧🇷";
  if (c === "usa" || c === "united states" || c === "us") return "🇺🇸";
  if (c === "china" || c === "cn") return "🇨🇳";
  if (c === "india" || c === "in") return "🇮🇳";
  if (c === "mexico" || c === "mx" || c === "méxico") return "🇲🇽";
  if (c === "vietnam" || c === "vn") return "🇻🇳";
  if (c === "france" || c === "fr" || c === "francia") return "🇫🇷";
  if (c === "italy" || c === "it" || c === "italia") return "🇮🇹";
  if (c === "uk" || c === "united kingdom" || c === "gb") return "🇬🇧";
  if (c === "sweden" || c === "se" || c === "suecia") return "🇸🇪";
  if (c === "norway" || c === "no" || c === "noruega") return "🇳🇴";
  if (c === "finland" || c === "fi" || c === "finlandia") return "🇫🇮";
  return "🌐";
}

export function getProjectRegion(country?: string | null): "Europe" | "Americas" | "APAC" {
  if (!country) return "Europe";
  const c = country.toLowerCase().trim();
  if (
    [
      "canada", "united states", "usa", "us", "mexico", "brazil", "brasil",
      "chile", "argentina", "peru", "ecuador", "colombia", "uruguay"
    ].includes(c)
  ) {
    return "Americas";
  }
  if (
    [
      "australia", "india", "china", "vietnam", "japan", "south korea", "korea",
      "indonesia", "philippines", "thailand", "taiwan", "south africa", "pakistan"
    ].includes(c)
  ) {
    return "APAC";
  }
  return "Europe";
}

export const MASTER_QUALIFIED_TMS: MasterTowerManufacturer[] = [
  // EUROPE & ADJACENT
  {
    id: "manu-windar-renovables",
    name: "Windar Renovables",
    country: "Spain",
    countryCode: "ES",
    region: "Europe",
    flag: "🇪🇸",
    plantLocation: "Avilés (Asturias) & Linares (Jaén)",
    logisticsMode: "quay_port",
    portOrCorridor: "Direct Deepwater Quay Port of Avilés",
    monthlyCapacityWtg: 14,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000", "N175/6.X"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Strategic partner for heavy steel section towers with direct Atlantic sea access.",
    active: true,
  },
  {
    id: "manu-haizea-wind",
    name: "Haizea Wind Group",
    country: "Spain",
    countryCode: "ES",
    region: "Europe",
    flag: "🇪🇸",
    plantLocation: "Port of Bilbao (Quay) & Aranda de Duero",
    logisticsMode: "quay_port",
    portOrCorridor: "Direct Deepwater Quay Access (Port of Bilbao)",
    monthlyCapacityWtg: 16,
    maxDiameterM: 7.0,
    platforms: ["Delta 4000 (N163/N175)", "N149/5.X", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "High capacity facility in Bilbao port & Aranda specialized in large diameter TS118/TS113 sections.",
    active: true,
  },
  {
    id: "manu-cswind-portugal",
    name: "CSWind Portugal",
    country: "Portugal",
    countryCode: "PT",
    region: "Europe",
    flag: "🇵🇹",
    plantLocation: "Sever do Vouga & Port of Aveiro",
    logisticsMode: "quay_port",
    portOrCorridor: "Direct Deepwater Quay (Port of Aveiro)",
    monthlyCapacityWtg: 15,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Global leader in onshore & offshore wind tower fabrication with Atlantic sea shipping terminal.",
    active: true,
  },
  {
    id: "manu-gri-renewable",
    name: "GRI Renewable Industries",
    country: "Spain",
    countryCode: "ES",
    region: "Europe",
    flag: "🇪🇸",
    plantLocation: "Port of Seville & Galicia (O Carballiño)",
    logisticsMode: "quay_port",
    portOrCorridor: "Port of Seville River Terminal & Sea Freight",
    monthlyCapacityWtg: 12,
    maxDiameterM: 6.0,
    platforms: ["Delta 4000 (N149/N163)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Multi-facility qualified supplier across Europe and Americas.",
    active: true,
  },
  {
    id: "manu-kgw-germany",
    name: "KGW Schweriner Maschinenbau",
    country: "Germany",
    countryCode: "DE",
    region: "Europe",
    flag: "🇩🇪",
    plantLocation: "Schwerin (Mecklenburg-Vorpommern)",
    logisticsMode: "overland_rail",
    portOrCorridor: "Baltic Sea Corridor (Wismar Port) & Heavy Rail",
    monthlyCapacityWtg: 10,
    maxDiameterM: 6.0,
    platforms: ["Delta 4000 (N149/N163)", "Delta 3000", "DIBt Type Certified"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Specialized in large diameter tubular steel towers with full German DIBt compliance.",
    active: true,
  },
  {
    id: "manu-siag-germany",
    name: "SIAG Germany",
    country: "Germany",
    countryCode: "DE",
    region: "Europe",
    flag: "🇩🇪",
    plantLocation: "Leipzig & Ruhland",
    logisticsMode: "overland_rail",
    portOrCorridor: "Central European Highway & Inland Barge",
    monthlyCapacityWtg: 8,
    maxDiameterM: 5.5,
    platforms: ["Delta 4000 (N149)", "Delta 3000", "DIBt Type Certified"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Qualified Tier-1 Tower Fabricator. Contracted for central European projects.",
    active: true,
  },
  {
    id: "manu-welcon-denmark",
    name: "Welcon A/S",
    country: "Denmark",
    countryCode: "DK",
    region: "Europe",
    flag: "🇩🇰",
    plantLocation: "Give & Port of Grenaa",
    logisticsMode: "quay_port",
    portOrCorridor: "Direct Deepwater Berth Access (Port of Grenaa)",
    monthlyCapacityWtg: 12,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000", "Cold Climate Heavy Steel"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Pioneer manufacturer for heavy Nordic and Northern European towers.",
    active: true,
  },
  {
    id: "manu-eiffage-metal",
    name: "Eiffage Metal",
    country: "Spain",
    countryCode: "ES",
    region: "Europe",
    flag: "🇪🇸",
    plantLocation: "Albacete (Castilla-La Mancha)",
    logisticsMode: "overland_rail",
    portOrCorridor: "Spanish Highway Heavy-Haul Transport Network",
    monthlyCapacityWtg: 8,
    maxDiameterM: 5.5,
    platforms: ["Delta 4000 (N149/N163)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Inland automated fabrication line with rapid dispatch across the Iberian peninsula.",
    active: true,
  },
  {
    id: "manu-baltic-operator",
    name: "Baltic Operator (GSG Towers)",
    country: "Poland",
    countryCode: "PL",
    region: "Europe",
    flag: "🇵🇱",
    plantLocation: "Port of Gdansk",
    logisticsMode: "quay_port",
    portOrCorridor: "Baltic Sea Direct Deepwater Quay Access",
    monthlyCapacityWtg: 10,
    maxDiameterM: 6.0,
    platforms: ["Delta 4000", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Major Baltic manufacturing terminal for heavy cylindrical tower sections.",
    active: true,
  },
  {
    id: "manu-cswind-turkey",
    name: "CSWind Turkey",
    country: "Turkey",
    countryCode: "TR",
    region: "Europe",
    flag: "🇹🇷",
    plantLocation: "Port of Aliaga (Izmir)",
    logisticsMode: "quay_port",
    portOrCorridor: "Aegean Sea Deepwater Marine Terminal",
    monthlyCapacityWtg: 12,
    maxDiameterM: 6.2,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Key export hub supplying Mediterranean, Southern European and Middle Eastern projects.",
    active: true,
  },
  {
    id: "manu-cimtas-steel",
    name: "Cimtas Steel",
    country: "Turkey",
    countryCode: "TR",
    region: "Europe",
    flag: "🇹🇷",
    plantLocation: "Gemlik Port (Bursa)",
    logisticsMode: "quay_port",
    portOrCorridor: "Dedicated Marine Terminal Quay (Sea of Marmara)",
    monthlyCapacityWtg: 14,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "High capacity manufacturer with proprietary port for seamless maritime shipment to Europe.",
    active: true,
  },

  // AMERICAS (NORTH & SOUTH AMERICA)
  {
    id: "manu-marmen-canada",
    name: "Marmen Inc.",
    country: "Canada",
    countryCode: "CA",
    region: "Americas",
    flag: "🇨🇦",
    plantLocation: "Matane & Trois-Rivières (Quebec)",
    logisticsMode: "quay_port",
    portOrCorridor: "St. Lawrence Seaway Deepwater Port & Canadian Rail",
    monthlyCapacityWtg: 14,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000", "CSA Compliant"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc", "Higgins Approved"],
    notes: "Primary Canadian qualified manufacturer with cold climate steel expertise & Canadian CSA certification.",
    active: true,
  },
  {
    id: "manu-arcosa-wind",
    name: "Arcosa Wind Towers",
    country: "United States",
    countryCode: "US",
    region: "Americas",
    flag: "🇺🇸",
    plantLocation: "Tulsa (OK) & Newton (IA)",
    logisticsMode: "overland_rail",
    portOrCorridor: "BNSF / Union Pacific Heavy Rail Siding & Interstate",
    monthlyCapacityWtg: 16,
    maxDiameterM: 6.0,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Major North American wind tower fabricator with direct rail connections across the US and Canadian border.",
    active: true,
  },
  {
    id: "manu-cswind-usa",
    name: "CSWind USA",
    country: "United States",
    countryCode: "US",
    region: "Americas",
    flag: "🇺🇸",
    plantLocation: "Pueblo (Colorado)",
    logisticsMode: "overland_rail",
    portOrCorridor: "Largest Dedicated Wind Tower Facility in the Americas",
    monthlyCapacityWtg: 20,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000 (N163/N175)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "State-of-the-art automated manufacturing complex serving onshore wind farms throughout the Americas.",
    active: true,
  },
  {
    id: "manu-gri-usa",
    name: "GRI Towers USA",
    country: "United States",
    countryCode: "US",
    region: "Americas",
    flag: "🇺🇸",
    plantLocation: "Amarillo (Texas)",
    logisticsMode: "overland_rail",
    portOrCorridor: "Class-1 Rail Line Direct Facility Siding",
    monthlyCapacityWtg: 12,
    maxDiameterM: 6.2,
    platforms: ["Delta 4000 (N149/N163)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Strategic central US production facility specialized in high hub-height steel tubular sections.",
    active: true,
  },
  {
    id: "manu-windar-mexico",
    name: "Windar Mexico",
    country: "Mexico",
    countryCode: "MX",
    region: "Americas",
    flag: "🇲🇽",
    plantLocation: "Port of Altamira (Tamaulipas)",
    logisticsMode: "quay_port",
    portOrCorridor: "Gulf of Mexico Direct Deepwater Berth",
    monthlyCapacityWtg: 10,
    maxDiameterM: 6.0,
    platforms: ["Delta 4000 (N149/N163)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Coastal manufacturing facility enabling efficient maritime shipments to the US, Mexico & Latin America.",
    active: true,
  },
  {
    id: "manu-gri-calvino",
    name: "GRI Calvino",
    country: "Brazil / Argentina",
    countryCode: "BR",
    region: "Americas",
    flag: "🇧🇷",
    plantLocation: "Porto de Suape (PE, Brazil) & Florencio Varela (AR)",
    logisticsMode: "quay_port",
    portOrCorridor: "Suape Deepwater Port & South American Network",
    monthlyCapacityWtg: 12,
    maxDiameterM: 6.0,
    platforms: ["Delta 4000", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Qualified supplier for Mercosur projects in Brazil, Chile, Argentina and Colombia.",
    active: true,
  },

  // APAC & REST OF WORLD
  {
    id: "manu-cswind-vietnam",
    name: "CSWind Vietnam",
    country: "Vietnam",
    countryCode: "VN",
    region: "APAC",
    flag: "🇻🇳",
    plantLocation: "Phu My Industrial Zone (Vung Tau)",
    logisticsMode: "quay_port",
    portOrCorridor: "Deepwater Marine Export Berth (Vung Tau Port)",
    monthlyCapacityWtg: 18,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000 (N163/N175)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra", "Annex P02-Rc"],
    notes: "Global high-efficiency manufacturing terminal supplying Australia, APAC and ocean export projects.",
    active: true,
  },
  {
    id: "manu-kenertec-power",
    name: "Kenertec Power",
    country: "Indonesia",
    countryCode: "ID",
    region: "APAC",
    flag: "🇮🇩",
    plantLocation: "Cilegon Port (Banten)",
    logisticsMode: "quay_port",
    portOrCorridor: "Direct Deepwater Export Berth",
    monthlyCapacityWtg: 10,
    maxDiameterM: 6.0,
    platforms: ["Delta 4000", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Dedicated wind tower fabrication plant with direct sea transport across the Asia-Pacific basin.",
    active: true,
  },
  {
    id: "manu-dongkuk-sc",
    name: "Dongkuk S&C",
    country: "South Korea",
    countryCode: "KR",
    region: "APAC",
    flag: "🇰🇷",
    plantLocation: "Pohang Industrial Port",
    logisticsMode: "quay_port",
    portOrCorridor: "Direct Marine Berth Quay for Ocean Vessels",
    monthlyCapacityWtg: 12,
    maxDiameterM: 6.2,
    platforms: ["Delta 4000 (N163/N149)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "High precision fabrication with proven track record in Asian and Australian wind developments.",
    active: true,
  },
  {
    id: "manu-dajin-heavy",
    name: "Dajin Heavy Industry",
    country: "China",
    countryCode: "CN",
    region: "APAC",
    flag: "🇨🇳",
    plantLocation: "Penglai Marine Heavy Industry Base (Shandong)",
    logisticsMode: "quay_port",
    portOrCorridor: "100,000 DWT Direct Quay Access for Heavy-Lift Vessels",
    monthlyCapacityWtg: 22,
    maxDiameterM: 7.5,
    platforms: ["Delta 4000 (N163/N175)", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "World-scale coastal production base capable of extra-large diameter heavy cylindrical tower sections.",
    active: true,
  },
  {
    id: "manu-tsp-shanghai",
    name: "TSP (Shanghai Taishen)",
    country: "China",
    countryCode: "CN",
    region: "APAC",
    flag: "🇨🇳",
    plantLocation: "Taicang Port & Baoshan (Shanghai)",
    logisticsMode: "quay_port",
    portOrCorridor: "Yangtze River Deepwater Marine Terminal",
    monthlyCapacityWtg: 16,
    maxDiameterM: 6.5,
    platforms: ["Delta 4000", "Delta 3000"],
    tcoApprovedCodes: ["Annex P02-Ra"],
    notes: "Long-standing Nordex qualified supplier with dedicated deepwater berths for international export.",
    active: true,
  },
];


export function isManufacturerMatch(tmName: string, ruleMfrName: string): boolean {
  if (!tmName || !ruleMfrName) return false;
  const a = tmName.toLowerCase().replace(/[^a-z0-9]/g, "");
  const b = ruleMfrName.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (a.includes(b) || b.includes(a)) return true;

  const keywords = [
    "windar", "haizea", "cswind", "gri", "welcon", "kgw", "siag",
    "arcosa", "marmen", "titan", "dacheng", "chengxi", "dajin",
    "tsp", "cimtas", "gesbey", "ates", "pugliese", "emek", "eiffage",
    "baltic", "martifer", "kenertec"
  ];
  for (const kw of keywords) {
    if (a.includes(kw) && b.includes(kw)) return true;
  }
  return false;
}

export interface TMCompatibilityResult {
  isCompatible: boolean;
  steel: {
    compatible: boolean;
    contractId: string;
    supplierName: string;
    note: string;
  };
  flanges: {
    compatible: boolean;
    contractId: string;
    supplierName: string;
    note: string;
  };
  doorFrames: {
    compatible: boolean;
    contractId: string;
    supplierName: string;
    note: string;
  };
  internals: {
    compatible: boolean;
    contractId: string;
    supplierName: string;
    note: string;
  };
  badges: string[];
}

export function getTMCompatibility(
  tm: { name: string; region?: string; country?: string },
  project: Project | null,
  steelRules: any[],
  internalsRules: any[],
  flangesContracts: any[],
  doorFramesContracts: any[],
  steelContracts: any[],
  internalsContracts: any[]
): TMCompatibilityResult {
  const projectRegion = project ? getProjectRegion(project.installationCountry || project.country || (project as any).location) : "Europe";
  const tmRegion = tm.region || getProjectRegion(tm.country || "Spain");

  // 1. Steel Compatibility & Contract
  let steelCompatible = false;
  let steelContractId = "";
  let steelSupplierName = "";
  let steelNote = "";

  const sRule = steelRules.find((r: any) => isManufacturerMatch(tm.name, r.towerManufacturerId));
  if (sRule) {
    steelContractId = sRule.contractId;
    const matchContract = steelContracts.find((c: any) => c.id === sRule.contractId);
    steelSupplierName = matchContract?.supplierName || "ArcelorMittal";
    steelCompatible = true;
    steelNote = "SOW Rule Assigned";
  } else {
    const regionalSteel = steelContracts.find((c: any) => {
      if (tmRegion === "Europe") return c.supplierName?.toLowerCase().includes("arcelor") || c.supplierName?.toLowerCase().includes("salzgitter") || c.supplierName?.toLowerCase().includes("huta");
      if (tmRegion === "APAC") return c.supplierName?.toLowerCase().includes("posco") || c.supplierName?.toLowerCase().includes("baosteel");
      return true;
    }) || steelContracts[0];

    if (regionalSteel && tmRegion === projectRegion) {
      steelContractId = regionalSteel.id;
      steelSupplierName = regionalSteel.supplierName || "ArcelorMittal";
      steelCompatible = true;
      steelNote = "Regional Approval";
    } else {
      steelContractId = steelContracts[0]?.id || "";
      steelSupplierName = steelContracts[0]?.supplierName || "ArcelorMittal";
      steelCompatible = tmRegion === projectRegion;
      steelNote = tmRegion === projectRegion ? "Regional Approval" : "Out of Region";
    }
  }

  // 2. Flanges Compatibility & Contract
  let flangesCompatible = false;
  let flangesContractId = "";
  let flangesSupplierName = "";
  let flangesNote = "";

  const matchedFlangeContract = flangesContracts.find((c: any) =>
    c.allowedManufacturers?.some((am: any) => isManufacturerMatch(tm.name, am.manufacturerId))
  );

  if (matchedFlangeContract) {
    flangesContractId = matchedFlangeContract.id;
    flangesSupplierName = matchedFlangeContract.supplierName || "Iraeta Energy";
    flangesCompatible = true;
    flangesNote = "Manufacturer on Contract";
  } else {
    const fallbackFlange = flangesContracts.find((c: any) => {
      if (!c.allowedManufacturers || c.allowedManufacturers.length === 0) return true;
      return false;
    }) || flangesContracts[0];

    if (fallbackFlange && tmRegion === projectRegion) {
      flangesContractId = fallbackFlange.id;
      flangesSupplierName = fallbackFlange.supplierName || "Iraeta Energy";
      flangesCompatible = true;
      flangesNote = "Regional Approval";
    } else {
      flangesContractId = flangesContracts[0]?.id || "";
      flangesSupplierName = flangesContracts[0]?.supplierName || "Iraeta Energy";
      flangesCompatible = tmRegion === projectRegion;
      flangesNote = tmRegion === projectRegion ? "Regional Approval" : "Not Approved";
    }
  }

  // 3. Door Frames Compatibility & Contract
  let doorFramesCompatible = true;
  let doorFramesContractId = "";
  let doorFramesSupplierName = "";
  let doorFramesNote = "";

  const matchedDf = doorFramesContracts.find((c: any) =>
    c.allowedManufacturers?.some((am: any) => isManufacturerMatch(tm.name, am.manufacturerId))
  ) || doorFramesContracts[0];

  if (matchedDf) {
    doorFramesContractId = matchedDf.id;
    doorFramesSupplierName = matchedDf.supplierName || "Mock Door Frames Supplier";
    doorFramesCompatible = true;
    doorFramesNote = "Active Contract";
  }

  // 4. Internals Compatibility & Contract
  let internalsCompatible = false;
  let internalsContractId = "";
  let internalsSupplierName = "";
  let internalsNote = "";

  const intRule = internalsRules.find((r: any) => isManufacturerMatch(tm.name, r.towerManufacturerId));
  if (intRule) {
    internalsContractId = intRule.contractId;
    const matchInt = internalsContracts.find((c: any) => c.id === intRule.contractId);
    internalsSupplierName = matchInt?.supplierName || "Lynxeo";
    internalsCompatible = true;
    internalsNote = "SOW Rule Assigned";
  } else {
    const defaultInt = internalsContracts[0];
    if (defaultInt && tmRegion === projectRegion) {
      internalsContractId = defaultInt.id;
      internalsSupplierName = defaultInt.supplierName || "Lynxeo";
      internalsCompatible = true;
      internalsNote = "Regional Approval";
    } else {
      internalsContractId = defaultInt?.id || "";
      internalsSupplierName = defaultInt?.supplierName || "Lynxeo";
      internalsCompatible = tmRegion === projectRegion;
      internalsNote = tmRegion === projectRegion ? "Regional Approval" : "Out of Region";
    }
  }

  const isCompatible = steelCompatible && flangesCompatible && internalsCompatible && doorFramesCompatible;

  return {
    isCompatible,
    steel: { compatible: steelCompatible, contractId: steelContractId, supplierName: steelSupplierName, note: steelNote },
    flanges: { compatible: flangesCompatible, contractId: flangesContractId, supplierName: flangesSupplierName, note: flangesNote },
    doorFrames: { compatible: doorFramesCompatible, contractId: doorFramesContractId, supplierName: doorFramesSupplierName, note: doorFramesNote },
    internals: { compatible: internalsCompatible, contractId: internalsContractId, supplierName: internalsSupplierName, note: internalsNote },
    badges: [
      `Steel: ${steelSupplierName}`,
      `Flanges: ${flangesSupplierName}`,
      `Internals: ${internalsSupplierName}`,
    ],
  };
}

export interface ManufacturerContractConfig {
  manufacturerName: string;
  steelProvider: string;
  steelContract: string;
  steelAllocations?: CommodityContractAllocation[];
  isSteelLocked: boolean;
  flangesProvider: string;
  flangesContract: string;
  flangesAllocations?: CommodityContractAllocation[];
  isFlangesLocked: boolean;
  doorFramesProvider: string;
  doorFramesContract: string;
  doorFramesAllocations?: CommodityContractAllocation[];
  isDoorFramesLocked: boolean;
  internalsProvider: string;
  internalsContract: string;
  internalsAllocations: InternalsAllocation[];
  isInternalsLocked: boolean;
  conversionContract?: string;
  steelPortOfEntry?: string;
  steelExchangeRate?: number;
  steelLogisticCost?: number;
  steelIncoterm?: string;
  steelHandlingFeeRate?: number;
  steelAntiDumping?: number;
  steelTariff?: string;
  flangesPortOfEntry?: string;
  flangesExchangeRate?: number;
  flangesLogisticCost?: number;
  flangesIncoterm?: string;
  flangesHandlingFeeRate?: number;
  flangesAntiDumping?: number;
  flangesTariff?: string;
  flangesQuantity?: number;
  doorFramesPortOfEntry?: string;
  doorFramesExchangeRate?: number;
  doorFramesLogisticCost?: number;
  doorFramesIncoterm?: string;
  doorFramesHandlingFeeRate?: number;
  doorFramesAntiDumping?: number;
  doorFramesTariff?: string;
  doorFramesQuantity?: number;
  isSowCompliant: boolean;
  variantLabel?: string;
  variantKey?: string;
  isVariant?: boolean;
}

function ConversionPage() {
  const search = Route.useSearch() as any;
  const tab = search?.tab || "dashboard";
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  const {
    dbManufacturers,
    allProjects,
    steelContractsDB,
    dbRfqs,
    flangesContractsDB,
    doorFramesContractsDB,
    internalsContractsDB,
    internalsCatalog,
    internalsPricelistsDB,
    internalsLogisticsDB,
    dbOverrideNotifications,
    steelAllocationRulesDB,
    internalsAllocationRulesDB,
    dbCapacities,
  } = Route.useLoaderData();

  const resolveContractDisplayName = (
    category: "steel" | "flanges" | "doorframes" | "internals",
    rawValue?: string | null,
    fallback = ""
  ): string => {
    const trimmed = (rawValue || "").trim();
    if (!trimmed) return fallback;
    const list: Array<{ id?: string; contractName?: string }> =
      category === "steel"
        ? (steelContractsDB || [])
        : category === "flanges"
          ? (flangesContractsDB || [])
          : category === "doorframes"
            ? (doorFramesContractsDB || [])
            : (internalsContractsDB || []);

    return trimmed
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const match = list.find((c) => c.id === part || c.contractName === part);
        return match?.contractName || part;
      })
      .join(", ");
  };

  const FALLBACK_TOWER_MANUFACTURER_INTERNALS = useMemo(() => [
    { name: "Ladder", category: "Access & Safety" },
    { name: "Service Lift", category: "Access & Safety" },
    { name: "Interior Mechanical Internals", category: "Platforms & Structures" },
    { name: "Supply Cable (LV)", category: "Cables & Power" },
    { name: "Powercable Clamps", category: "Cables & Power" },
    { name: "Tower Lighting", category: "Lighting & Safety" },
    { name: "Tower Aviation Light", category: "Lighting & Safety" },
    { name: "Network Cable", category: "Electrical & Communications" },
    { name: "Tower Door", category: "Doors & Access" },
    { name: "Small Parts", category: "Hardware & Accessories" },
    { name: "Tarpaulins", category: "Protection & Transport" },
  ], []);

  const mfrCatalogComps = useMemo(() => {
    if (internalsCatalog && internalsCatalog.length > 0) {
      const filtered = internalsCatalog.filter(
        (c: any) =>
          c.destination === "Tower Manufacturer" ||
          getInternalsComponentDestination(c.name) === "Tower Manufacturer"
      );
      if (filtered.length > 0) return filtered;
    }
    return FALLBACK_TOWER_MANUFACTURER_INTERNALS;
  }, [internalsCatalog, FALLBACK_TOWER_MANUFACTURER_INTERNALS]);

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

  const projectsDB: Project[] = useMemo(() => (allProjects || []).map((p: any) => {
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
        componentName: "Service Lift",
        name: "Base Price",
        unitPrice: 3500.0,
        currency: "EUR",
      });
      internalsCosts.push({
        componentName: "Interior Mechanical Internals",
        name: "Base Price",
        unitPrice: 1200.0,
        currency: "EUR",
      });
      internalsCosts.push({
        componentName: "Ladder",
        name: "Base Price",
        unitPrice: 950.0,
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
      country: p.installationCountry || p.location || p.masterScheduleData?.country || p.country || "",
      installationCountry: p.installationCountry || p.location || p.masterScheduleData?.country || p.country || "",
      portOfDestination: p.destinationPort || p.portOfDestination || "",
      handlingFeeRate: Number(p.handlingFeeRate) || 0.02,
      towerTransportCost: Number(p.towerTransportCost) || 0,
      paintingSystem: p.paintingSystem || "C4",
      id: p.id,
      assignedGsm: p.assignedGsm || null,
      gsmManualOverride: !!p.gsmManualOverride,
      isAwarded: !!p.isAwarded,
      isActive: p.isActive !== false && !p.isAwarded,
      capaStatus: p.capaStatus || (p.isAwarded ? "awarded" : "active"),
      capaOrdered: p.capaOrdered || null,
      capaAwards: p.capaAwards || null,
      drawingSnapshot: (p.drawingSnapshot as RfqDrawingSnapshot | null) ?? null,
      drawingSummary: (p.drawingSummary as string | null) ?? null,
      urgencyLevel: (p.urgencyLevel as string | null) ?? null,
      firstExwDate: (p.firstExwDate as string | null) ?? null,
    };
  }), [allProjects]);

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
  const [capabilities, setCapabilities] = useState<Capability[]>(() => {
    if (dbCapacities && dbCapacities.length > 0) {
      return dbCapacities.map((c: any) => ({
        manufacturerId: c.manufacturerId,
        totalSections: Number(c.sectionsPerYear) || 200,
        assignedSections: Number(c.currentLoad) || 0,
        supportedModels: ["Delta 4000 (N163/N149)", "Delta 3000"],
      }));
    }
    return initialCapabilities;
  });
  const [rfqs, setRfqs] = useState<Rfq[]>((dbRfqs as any) || []);
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);

  // Portal Simulator State
  const [isSimulatingPortal, setIsSimulatingPortal] = useState(false);
  const [portalInputs, setPortalInputs] = useState<Record<string, any>>({});
  const [portalGrossSteel, setPortalGrossSteel] = useState<number>(0);
  const [portalFlangeCurrency, setPortalFlangeCurrency] = useState<string>("EUR");
  const [portalFlangeFxRate, setPortalFlangeFxRate] = useState<number>(1.0);

  // Audit Logs & Quotation Versions State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [selectedRfqVersions, setSelectedRfqVersions] = useState<RfqQuotationVersionRecord[]>([]);
  const [isLoadingRfqVersions, setIsLoadingRfqVersions] = useState(false);
  const [selectedRfqDetailTab, setSelectedRfqDetailTab] = useState<string>("overview");
  const [selectedVersionNumber, setSelectedVersionNumber] = useState<number | null>(null);
  const pendingInspectVersionRef = useRef<number | null>(null);
  const [showSubmittedQuotesView, setShowSubmittedQuotesView] = useState(false);
  const [submittedQuotations, setSubmittedQuotations] = useState<RfqQuotationVersionRecord[]>([]);
  const [isLoadingSubmittedQuotes, setIsLoadingSubmittedQuotes] = useState(false);
  const [showTowerLogView, setShowTowerLogView] = useState(false);
  const [towerLogisticsRequests, setTowerLogisticsRequests] = useState<TowerLogisticsRequestSummary[]>([]);
  const [isLoadingTowerLogistics, setIsLoadingTowerLogistics] = useState(false);
  const [rfqDispatchMode, setRfqDispatchMode] = useState<RfqDispatchMode>("tm_and_logistics");
  const [logisticsRequestNotes, setLogisticsRequestNotes] = useState("");
  const [isConfirmLogisticsOpen, setIsConfirmLogisticsOpen] = useState(false);
  const [isDispatchingLogistics, setIsDispatchingLogistics] = useState(false);
  const [logisticsDispatchResult, setLogisticsDispatchResult] = useState<DispatchTowerLogisticsResult | null>(null);
  const [isRequestRevisionModalOpen, setIsRequestRevisionModalOpen] = useState(false);
  const [revisionDaysInput, setRevisionDaysInput] = useState("7");
  const [revisionReasonInput, setRevisionReasonInput] = useState("");
  const [isRequestingRevision, setIsRequestingRevision] = useState(false);
  const [selectedRfqDeviations, setSelectedRfqDeviations] = useState<CostDeviationRecord[]>([]);
  const [isRequestDeviationModalOpen, setIsRequestDeviationModalOpen] = useState(false);

  useEffect(() => {
    if (selectedRfq) {
      getRfqAuditLogs({ data: { rfqId: selectedRfq.id } }).then(setAuditLogs);
      setIsLoadingRfqVersions(true);
      const targetVer = pendingInspectVersionRef.current;
      pendingInspectVersionRef.current = null;
      if (targetVer !== null) {
        setSelectedRfqDetailTab("versions");
        setSelectedVersionNumber(targetVer);
      } else {
        setSelectedRfqDetailTab("overview");
        setSelectedVersionNumber(null);
      }
      getRfqQuoteVersions({ data: { rfqId: selectedRfq.id } })
        .then((vers) => setSelectedRfqVersions(vers))
        .catch(() => setSelectedRfqVersions([]))
        .finally(() => setIsLoadingRfqVersions(false));
      getCostDeviationsForContext({ data: { rfqId: selectedRfq.id } })
        .then((devs) => setSelectedRfqDeviations(devs))
        .catch(() => setSelectedRfqDeviations([]));
    } else {
      setAuditLogs([]);
      setSelectedRfqVersions([]);
      setSelectedRfqDeviations([]);
      setSelectedVersionNumber(null);
      setSelectedRfqDetailTab("overview");
    }
  }, [selectedRfq]);

  useEffect(() => {
    if (!showSubmittedQuotesView) return;
    setIsLoadingSubmittedQuotes(true);
    getSubmittedQuotationsOverview()
      .then((rows) => setSubmittedQuotations(rows))
      .catch(() => setSubmittedQuotations([]))
      .finally(() => setIsLoadingSubmittedQuotes(false));
  }, [showSubmittedQuotesView, rfqs]);

  const refreshTowerLogisticsRequests = () => {
    setIsLoadingTowerLogistics(true);
    getTowerLogisticsRequests()
      .then((rows) => setTowerLogisticsRequests(rows))
      .catch(() => setTowerLogisticsRequests([]))
      .finally(() => setIsLoadingTowerLogistics(false));
  };

  useEffect(() => {
    refreshTowerLogisticsRequests();
  }, [showTowerLogView]);

  // Email Dispatch & GSM Validity Extension State
  const { currentUser } = useRole();
  const { refreshNotifications } = useNotifications();
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSupplier, setEmailSupplier] = useState("");
  const [emailDeadline, setEmailDeadline] = useState("14");
  const [isEmailing, setIsEmailing] = useState(false);
  const [isExtendModalOpen, setIsExtendModalOpen] = useState(false);
  const [extendDaysInput, setExtendDaysInput] = useState("7");
  const [extendNoteInput, setExtendNoteInput] = useState("");
  const [isExtendingValidity, setIsExtendingValidity] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<{
    magicLink?: string;
    previewUrl?: string | false;
    logisticsUrl?: string;
    logisticsPreviewUrl?: string | false;
    logisticsSkipped?: boolean;
    projectName?: string | null;
    logisticsTargetEmail?: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  // Comparison State
  const [isComparingRfqs, setIsComparingRfqs] = useState(false);
  const [compareSelectedProject, setCompareSelectedProject] = useState("");
  const [compareShowDetails, setCompareShowDetails] = useState(true);
  const [compareShowInternalsDeviations, setCompareShowInternalsDeviations] = useState(true);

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
  const [expandedManufacturers, setExpandedManufacturers] = useState<Record<string, boolean>>({});
  const [rfqGroupBy, setRfqGroupBy] = useState<"project" | "manufacturer">("project");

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
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [editingPendingRfqId, setEditingPendingRfqId] = useState<string | null>(null);
  const isResumingDraftRef = useRef(false);
  const [isConfirmDispatchOpen, setIsConfirmDispatchOpen] = useState(false);
  const [isUnsavedChangesDialogOpen, setIsUnsavedChangesDialogOpen] = useState(false);
  const [isRegisteringCap, setIsRegisteringCap] = useState(false);
  const [triggeredAccelerations, setTriggeredAccelerations] = useState<string[]>([]);

  // Create RFQ form state
  const [newRfqProjectName, setNewRfqProjectName] = useState("");
  const [isProjectSelectOpen, setIsProjectSelectOpen] = useState(false);
  const [projectSelectLifecycleFilter, setProjectSelectLifecycleFilter] = useState<"all" | "active" | "awarded">("active");
  const [projectSearchQuery, setProjectSearchQuery] = useState("");
  const [newRfqManufacturers, setNewRfqManufacturers] = useState<string[]>([]);
  const [newRfqProvider, setNewRfqProvider] = useState("");
  const [newRfqContract, setNewRfqContract] = useState("");
  const [newRfqSteelAllocations, setNewRfqSteelAllocations] = useState<CommodityContractAllocation[]>([]);
  const [isSteelLocked, setIsSteelLocked] = useState(true);
  const [newRfqFlangesProvider, setNewRfqFlangesProvider] = useState("");
  const [newRfqFlangesContract, setNewRfqFlangesContract] = useState("");
  const [newRfqFlangesAllocations, setNewRfqFlangesAllocations] = useState<CommodityContractAllocation[]>([]);
  const [isFlangesLocked, setIsFlangesLocked] = useState(true);
  const [newRfqDoorFramesProvider, setNewRfqDoorFramesProvider] = useState("");
  const [newRfqDoorFramesContract, setNewRfqDoorFramesContract] = useState("");
  const [newRfqDoorFramesAllocations, setNewRfqDoorFramesAllocations] = useState<CommodityContractAllocation[]>([]);
  const [isDoorFramesLocked, setIsDoorFramesLocked] = useState(true);
  const [newRfqInternalsProvider, setNewRfqInternalsProvider] = useState("");
  const [newRfqInternalsContract, setNewRfqInternalsContract] = useState("");
  const [newRfqInternalsAllocations, setNewRfqInternalsAllocations] = useState<InternalsAllocation[]>([]);
  const [isInternalsLocked, setIsInternalsLocked] = useState(true);
  const [newRfqModel, setNewRfqModel] = useState("");
  const [newRfqQty, setNewRfqQty] = useState(0);
  const [newRfqSteel, setNewRfqSteel] = useState(0);
  const [newRfqFlanges, setNewRfqFlanges] = useState(0);
  const [newRfqFlangesStr, setNewRfqFlangesStr] = useState("");
  const [newRfqFlangesPortOfEntry, setNewRfqFlangesPortOfEntry] = useState("Rotterdam / Bilbao Port");
  const [newRfqFlangesExchangeRate, setNewRfqFlangesExchangeRate] = useState(1.0);
  const [newRfqFlangesLogisticCost, setNewRfqFlangesLogisticCost] = useState(0);
  const [newRfqFlangesIncoterm, setNewRfqFlangesIncoterm] = useState("FCA");
  const [newRfqFlangesHandlingFeeRate, setNewRfqFlangesHandlingFeeRate] = useState(0.02);
  const [newRfqFlangesAntiDumping, setNewRfqFlangesAntiDumping] = useState(0.0);
  const [newRfqSteelTariff, setNewRfqSteelTariff] = useState("");
  const [newRfqSteelPortOfEntry, setNewRfqSteelPortOfEntry] = useState("Rotterdam / Bilbao Port");
  const [newRfqSteelExchangeRate, setNewRfqSteelExchangeRate] = useState(1.0);
  const [newRfqSteelLogisticCost, setNewRfqSteelLogisticCost] = useState(200.0);
  const [newRfqSteelIncoterm, setNewRfqSteelIncoterm] = useState("FCA");
  const [newRfqSteelHandlingFeeRate, setNewRfqSteelHandlingFeeRate] = useState(0.02);
  const [newRfqSteelAntiDumping, setNewRfqSteelAntiDumping] = useState(0.0);
  const [newRfqFlangesTariff, setNewRfqFlangesTariff] = useState("");
  const [newRfqDoorFrames, setNewRfqDoorFrames] = useState(0);
  const [newRfqDoorFramesStr, setNewRfqDoorFramesStr] = useState("");
  const [newRfqDoorFramesPortOfEntry, setNewRfqDoorFramesPortOfEntry] = useState("Rotterdam / Bilbao Port");
  const [newRfqDoorFramesExchangeRate, setNewRfqDoorFramesExchangeRate] = useState(1.0);
  const [newRfqDoorFramesLogisticCost, setNewRfqDoorFramesLogisticCost] = useState(0);
  const [newRfqDoorFramesIncoterm, setNewRfqDoorFramesIncoterm] = useState("FCA");
  const [newRfqDoorFramesHandlingFeeRate, setNewRfqDoorFramesHandlingFeeRate] = useState(0.02);
  const [newRfqDoorFramesAntiDumping, setNewRfqDoorFramesAntiDumping] = useState(0.0);
  const [newRfqDoorFramesTariff, setNewRfqDoorFramesTariff] = useState("");
  const [contractsByManufacturer, setContractsByManufacturer] = useState<Record<string, ManufacturerContractConfig>>({});
  const [activeContractTm, setActiveContractTm] = useState<string>("");
  const [newRfqConversionContract, setNewRfqConversionContract] = useState<string>("SPOT");

  // New RFQ dynamic tables & governance state
  const [newRfqBOM, setNewRfqBOM] = useState<RfqItem[]>([]);
  const [newRfqConversionItems, setNewRfqConversionItems] = useState<RfqConversionItem[]>([]);
  const [liveDrawingSnapshotOverride, setLiveDrawingSnapshotOverride] = useState<{
    scopeKey: string;
    snapshot: RfqDrawingSnapshot | null;
  } | null>(null);
  const [isRefreshingDrawing, setIsRefreshingDrawing] = useState(false);
  const [rfqModalTab, setRfqModalTab] = useState<"scope" | "contracts" | "manufacturers" | "schedule" | "tco">("scope");
  const [capaSchedule, setCapaSchedule] = useState<Awaited<ReturnType<typeof getProjectCapaSchedule>>>(null);
  const [isLoadingCapaSchedule, setIsLoadingCapaSchedule] = useState(false);
  const [activeDeliveryTm, setActiveDeliveryTm] = useState<string>("");
  const [deliverySchedulesByManufacturer, setDeliverySchedulesByManufacturer] = useState<Record<string, CapaProjectScheduleData>>({});
  const [capaAllocationMode, setCapaAllocationMode] = useState<"competitive" | "split">("competitive");
  const [splitWtgByManufacturer, setSplitWtgByManufacturer] = useState<Record<string, number>>({});
  const [expandedContracts, setExpandedContracts] = useState<{
    steel: boolean;
    flanges: boolean;
    doorframes: boolean;
    internals: boolean;
    conversion: boolean;
  }>({
    steel: false,
    flanges: false,
    doorframes: false,
    internals: false,
    conversion: false,
  });
  const toggleContractExpanded = (section: "steel" | "flanges" | "doorframes" | "internals" | "conversion") => {
    setExpandedContracts((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };
  const [newRfqSections, setNewRfqSections] = useState<string[]>([
    "Complete Tower Unit",
  ]);
  const [newRfqPartialNotes, setNewRfqPartialNotes] = useState("");
  const [newRfqHandlingFeeRate, setNewRfqHandlingFeeRate] = useState(0.02);
  const [newRfqTargetConversionPerTower, setNewRfqTargetConversionPerTower] = useState<number>(65000);
  const [newRfqDestinationPort, setNewRfqDestinationPort] = useState("");
  // Master Ports Catalog State (Option 2: Hybrid Catalog + Register New Port)
  const [masterPorts, setMasterPorts] = useState<DischargePort[]>(() => getAllDischargePorts());
  const [portSearchTerm, setPortSearchTerm] = useState("");
  const [isPortComboboxOpen, setIsPortComboboxOpen] = useState(false);
  const [isNewPortDialogOpen, setIsNewPortDialogOpen] = useState(false);
  const [newPortForm, setNewPortForm] = useState({
    name: "",
    country: "",
    unlocode: "",
    region: "Europe" as DischargePort["region"],
  });
  const [newPortFormError, setNewPortFormError] = useState("");
  const [newRfqPaintingSystem, setNewRfqPaintingSystem] = useState("C4");
  const [newRfqTowerTransportCost, setNewRfqTowerTransportCost] = useState(18500);
  const [manuViewMode, setManuViewMode] = useState<"cards" | "table">("cards");
  const [manuSearchTerm, setManuSearchTerm] = useState<string>("");
  const [manuRegionFilter, setManuRegionFilter] = useState<"ALL" | "Europe" | "APAC" | "Americas">("ALL");
  const [isRequestingLogistics, setIsRequestingLogistics] = useState(false);

  const [projectTco, setProjectTco] = useState<ProjectTcoRecord | null>(null);
  const [loadingTco, setLoadingTco] = useState(false);
  const [selectedTcoRevision, setSelectedTcoRevision] = useState<string>("");
  const [tcoStats, setTcoStats] = useState<TcoCatalogStats | null>(null);
  const [newRfqTcoCategoryFilter, setNewRfqTcoCategoryFilter] = useState<string>("ALL");
  const [newRfqTcoSearchFilter, setNewRfqTcoSearchFilter] = useState<string>("");
  const [newRfqTcoSubView, setNewRfqTcoSubView] = useState<"TM" | "ALL_YES" | "FULL_DOC">("TM");

  // Governance and contract overrides audit state
  const [overrideNotifications, setOverrideNotifications] = useState<any[]>((dbOverrideNotifications as any) || []);
  const [showOverrideAuditDrawer, setShowOverrideAuditDrawer] = useState(false);
  const [govStatusFilter, setGovStatusFilter] = useState<"all" | "pending" | "reviewed">("all");
  const [govSearchQuery, setGovSearchQuery] = useState("");
  const [govComponentFilter, setGovComponentFilter] = useState("all");
  const [isApprovingAllGov, setIsApprovingAllGov] = useState(false);
  const [overridePrompt, setOverridePrompt] = useState<{
    open: boolean;
    componentType: "steel" | "flanges" | "door_frames" | "internals";
    originalContractId: string;
    pendingContractId: string;
    pendingSupplier: string;
    reason: string;
    onConfirm: (reason: string) => void;
  }>({
    open: false,
    componentType: "steel",
    originalContractId: "",
    pendingContractId: "",
    pendingSupplier: "",
    reason: "",
    onConfirm: () => {},
  });
  const [pendingRfqOverrides, setPendingRfqOverrides] = useState<
    Partial<Record<OverrideComponentType, { originalSummary: string; reason: string }>>
  >({});

  const totalBomSum = useMemo(() => {
    return newRfqBOM.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
  }, [newRfqBOM]);

  const normalizedNewRfqInternals = useMemo(() => {
    return normalizeRfqInternalsList(newRfqInternalsAllocations, (cid) =>
      resolveContractDisplayName("internals", cid, "SPOT")
    );
  }, [newRfqInternalsAllocations, internalsContractsDB]);

  const internalsBreakdownSummary = useMemo(() => {
    return summarizeRfqInternals(normalizedNewRfqInternals, newRfqQty || 0, totalBomSum);
  }, [normalizedNewRfqInternals, newRfqQty, totalBomSum]);

  const directBuyTotalPerTower = useMemo(() => {
    return newRfqQty > 0 ? totalBomSum / newRfqQty : 0;
  }, [totalBomSum, newRfqQty]);

  const handlingFeePerTower = useMemo(() => {
    return directBuyTotalPerTower * (newRfqHandlingFeeRate || 0.02);
  }, [directBuyTotalPerTower, newRfqHandlingFeeRate]);

  const towerCostPerTower = useMemo(() => {
    return directBuyTotalPerTower + handlingFeePerTower + (newRfqTargetConversionPerTower || 0);
  }, [directBuyTotalPerTower, handlingFeePerTower, newRfqTargetConversionPerTower]);

  const simulatedLandedCostPerTower = useMemo(() => {
    return towerCostPerTower + (newRfqTowerTransportCost || 0);
  }, [towerCostPerTower, newRfqTowerTransportCost]);

  const totalLotLandedCost = useMemo(() => {
    return simulatedLandedCostPerTower * (newRfqQty || 1);
  }, [simulatedLandedCostPerTower, newRfqQty]);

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

  const updateSteelAllocation = (id: string, updates: Partial<CommodityContractAllocation>) => {
    setNewRfqSteelAllocations((prev) => {
      const baseList = prev.length > 0 ? prev : [{
        id: id || `steel-${Date.now()}-primary`,
        supplierName: newRfqProvider,
        contractId: newRfqContract,
        allocatedQty: newRfqSteel,
        portOfEntry: newRfqSteelPortOfEntry,
        exchangeRate: newRfqSteelExchangeRate,
        logisticCost: newRfqSteelLogisticCost,
        incoterm: newRfqSteelIncoterm,
        handlingFeeRate: newRfqSteelHandlingFeeRate,
        antiDumping: newRfqSteelAntiDumping,
        tariff: newRfqSteelTariff,
      }];
      const next = baseList.map((item) => (item.id === id || baseList.length === 1 ? { ...item, ...updates } : item));
      if (next[0]) {
        if (updates.supplierName !== undefined) setNewRfqProvider(next[0].supplierName);
        if (updates.contractId !== undefined) setNewRfqContract(next[0].contractId);
        if (updates.portOfEntry !== undefined) setNewRfqSteelPortOfEntry(next[0].portOfEntry || "");
        if (updates.exchangeRate !== undefined) setNewRfqSteelExchangeRate(next[0].exchangeRate || 1.0);
        if (updates.logisticCost !== undefined) setNewRfqSteelLogisticCost(next[0].logisticCost || 0);
        if (updates.incoterm !== undefined) setNewRfqSteelIncoterm(next[0].incoterm || "FCA");
        if (updates.handlingFeeRate !== undefined) setNewRfqSteelHandlingFeeRate(next[0].handlingFeeRate || 0.02);
        if (updates.antiDumping !== undefined) setNewRfqSteelAntiDumping(next[0].antiDumping || 0.0);
        if (updates.tariff !== undefined) setNewRfqSteelTariff(next[0].tariff || "");
      }
      return next;
    });
  };

  const removeSteelAllocation = (id: string) => {
    setNewRfqSteelAllocations((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next[0]) {
        setNewRfqProvider(next[0].supplierName);
        setNewRfqContract(next[0].contractId);
      }
      return next;
    });
  };

  const addSteelAllocation = () => {
    const defaultSupplier = steelProvidersDB[0] || "";
    const matchedContracts = steelContractsDB.filter((c: any) => c.status === "active" && (!defaultSupplier || c.supplierName === defaultSupplier));
    const defaultContract = matchedContracts[0]?.id || "SPOT";
    setNewRfqSteelAllocations((prev) => {
      const baseList = prev.length > 0 ? prev : [{
        id: `steel-${Date.now()}-primary`,
        supplierName: newRfqProvider,
        contractId: newRfqContract,
        allocatedQty: newRfqSteel,
        portOfEntry: newRfqSteelPortOfEntry,
        exchangeRate: newRfqSteelExchangeRate,
        logisticCost: newRfqSteelLogisticCost,
        incoterm: newRfqSteelIncoterm,
        handlingFeeRate: newRfqSteelHandlingFeeRate,
        antiDumping: newRfqSteelAntiDumping,
        tariff: newRfqSteelTariff,
      }];
      const currentAllocated = baseList.reduce((sum, a) => sum + (Number(a.allocatedQty) || 0), 0);
      const remaining = Math.max(0, newRfqSteel - currentAllocated);
      return [
        ...baseList,
        {
          id: `steel-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          supplierName: defaultSupplier,
          contractId: defaultContract,
          allocatedQty: remaining,
          portOfEntry: newRfqSteelPortOfEntry,
          exchangeRate: newRfqSteelExchangeRate,
          logisticCost: newRfqSteelLogisticCost,
          incoterm: newRfqSteelIncoterm,
          handlingFeeRate: newRfqSteelHandlingFeeRate,
          antiDumping: newRfqSteelAntiDumping,
          tariff: newRfqSteelTariff,
        },
      ];
    });
  };

  const updateFlangesAllocation = (id: string, updates: Partial<CommodityContractAllocation>) => {
    setNewRfqFlangesAllocations((prev) => {
      const baseList = prev.length > 0 ? prev : [{
        id: id || `flanges-${Date.now()}-primary`,
        supplierName: newRfqFlangesProvider,
        contractId: newRfqFlangesContract,
        allocatedQty: newRfqFlanges,
        portOfEntry: newRfqFlangesPortOfEntry,
        exchangeRate: newRfqFlangesExchangeRate,
        logisticCost: newRfqFlangesLogisticCost,
        incoterm: newRfqFlangesIncoterm,
        handlingFeeRate: newRfqFlangesHandlingFeeRate,
        antiDumping: newRfqFlangesAntiDumping,
        tariff: newRfqFlangesTariff,
      }];
      const next = baseList.map((item) => (item.id === id || baseList.length === 1 ? { ...item, ...updates } : item));
      if (next[0]) {
        if (updates.supplierName !== undefined) setNewRfqFlangesProvider(next[0].supplierName);
        if (updates.contractId !== undefined) setNewRfqFlangesContract(next[0].contractId);
        if (updates.portOfEntry !== undefined) setNewRfqFlangesPortOfEntry(next[0].portOfEntry || "");
        if (updates.exchangeRate !== undefined) setNewRfqFlangesExchangeRate(next[0].exchangeRate || 1.0);
        if (updates.logisticCost !== undefined) setNewRfqFlangesLogisticCost(next[0].logisticCost || 0);
        if (updates.incoterm !== undefined) setNewRfqFlangesIncoterm(next[0].incoterm || "FCA");
        if (updates.handlingFeeRate !== undefined) setNewRfqFlangesHandlingFeeRate(next[0].handlingFeeRate || 0.02);
        if (updates.antiDumping !== undefined) setNewRfqFlangesAntiDumping(next[0].antiDumping || 0.0);
        if (updates.tariff !== undefined) setNewRfqFlangesTariff(next[0].tariff || "");
      }
      return next;
    });
  };

  const removeFlangesAllocation = (id: string) => {
    setNewRfqFlangesAllocations((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next[0]) {
        setNewRfqFlangesProvider(next[0].supplierName);
        setNewRfqFlangesContract(next[0].contractId);
      }
      return next;
    });
  };

  const addFlangesAllocation = () => {
    const defaultSupplier = flangesProvidersDB[0] || "";
    const matchedContracts = flangesContractsDB.filter((c: any) => c.status === "active" && (!defaultSupplier || c.supplierName === defaultSupplier));
    const defaultContract = matchedContracts[0]?.id || "SPOT";
    setNewRfqFlangesAllocations((prev) => {
      const baseList = prev.length > 0 ? prev : [{
        id: `flanges-${Date.now()}-primary`,
        supplierName: newRfqFlangesProvider,
        contractId: newRfqFlangesContract,
        allocatedQty: newRfqFlanges,
        portOfEntry: newRfqFlangesPortOfEntry,
        exchangeRate: newRfqFlangesExchangeRate,
        logisticCost: newRfqFlangesLogisticCost,
        incoterm: newRfqFlangesIncoterm,
        handlingFeeRate: newRfqFlangesHandlingFeeRate,
        antiDumping: newRfqFlangesAntiDumping,
        tariff: newRfqFlangesTariff,
      }];
      const currentAllocated = baseList.reduce((sum, a) => sum + (Number(a.allocatedQty) || 0), 0);
      const remaining = Math.max(0, newRfqFlanges - currentAllocated);
      return [
        ...baseList,
        {
          id: `flanges-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          supplierName: defaultSupplier,
          contractId: defaultContract,
          allocatedQty: remaining,
          portOfEntry: newRfqFlangesPortOfEntry,
          exchangeRate: newRfqFlangesExchangeRate,
          logisticCost: newRfqFlangesLogisticCost,
          incoterm: newRfqFlangesIncoterm,
          handlingFeeRate: newRfqFlangesHandlingFeeRate,
          antiDumping: newRfqFlangesAntiDumping,
          tariff: newRfqFlangesTariff,
        },
      ];
    });
  };

  const updateDoorFramesAllocation = (id: string, updates: Partial<CommodityContractAllocation>) => {
    setNewRfqDoorFramesAllocations((prev) => {
      const baseList = prev.length > 0 ? prev : [{
        id: id || `df-${Date.now()}-primary`,
        supplierName: newRfqDoorFramesProvider,
        contractId: newRfqDoorFramesContract,
        allocatedQty: newRfqDoorFrames,
        portOfEntry: newRfqDoorFramesPortOfEntry,
        exchangeRate: newRfqDoorFramesExchangeRate,
        logisticCost: newRfqDoorFramesLogisticCost,
        incoterm: newRfqDoorFramesIncoterm,
        handlingFeeRate: newRfqDoorFramesHandlingFeeRate,
        antiDumping: newRfqDoorFramesAntiDumping,
        tariff: newRfqDoorFramesTariff,
      }];
      const next = baseList.map((item) => (item.id === id || baseList.length === 1 ? { ...item, ...updates } : item));
      if (next[0]) {
        if (updates.supplierName !== undefined) setNewRfqDoorFramesProvider(next[0].supplierName);
        if (updates.contractId !== undefined) setNewRfqDoorFramesContract(next[0].contractId);
        if (updates.portOfEntry !== undefined) setNewRfqDoorFramesPortOfEntry(next[0].portOfEntry || "");
        if (updates.exchangeRate !== undefined) setNewRfqDoorFramesExchangeRate(next[0].exchangeRate || 1.0);
        if (updates.logisticCost !== undefined) setNewRfqDoorFramesLogisticCost(next[0].logisticCost || 0);
        if (updates.incoterm !== undefined) setNewRfqDoorFramesIncoterm(next[0].incoterm || "FCA");
        if (updates.handlingFeeRate !== undefined) setNewRfqDoorFramesHandlingFeeRate(next[0].handlingFeeRate || 0.02);
        if (updates.antiDumping !== undefined) setNewRfqDoorFramesAntiDumping(next[0].antiDumping || 0.0);
        if (updates.tariff !== undefined) setNewRfqDoorFramesTariff(next[0].tariff || "");
      }
      return next;
    });
  };

  const removeDoorFramesAllocation = (id: string) => {
    setNewRfqDoorFramesAllocations((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next[0]) {
        setNewRfqDoorFramesProvider(next[0].supplierName);
        setNewRfqDoorFramesContract(next[0].contractId);
      }
      return next;
    });
  };

  const addDoorFramesAllocation = () => {
    const defaultSupplier = doorFramesProvidersDB[0] || "";
    const matchedContracts = doorFramesContractsDB.filter((c: any) => c.status === "active" && (!defaultSupplier || c.supplierName === defaultSupplier));
    const defaultContract = matchedContracts[0]?.id || "SPOT";
    setNewRfqDoorFramesAllocations((prev) => {
      const baseList = prev.length > 0 ? prev : [{
        id: `df-${Date.now()}-primary`,
        supplierName: newRfqDoorFramesProvider,
        contractId: newRfqDoorFramesContract,
        allocatedQty: newRfqDoorFrames,
        portOfEntry: newRfqDoorFramesPortOfEntry,
        exchangeRate: newRfqDoorFramesExchangeRate,
        logisticCost: newRfqDoorFramesLogisticCost,
        incoterm: newRfqDoorFramesIncoterm,
        handlingFeeRate: newRfqDoorFramesHandlingFeeRate,
        antiDumping: newRfqDoorFramesAntiDumping,
        tariff: newRfqDoorFramesTariff,
      }];
      const currentAllocated = baseList.reduce((sum, a) => sum + (Number(a.allocatedQty) || 0), 0);
      const remaining = Math.max(0, newRfqDoorFrames - currentAllocated);
      return [
        ...baseList,
        {
          id: `df-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          supplierName: defaultSupplier,
          contractId: defaultContract,
          allocatedQty: remaining,
          portOfEntry: newRfqDoorFramesPortOfEntry,
          exchangeRate: newRfqDoorFramesExchangeRate,
          logisticCost: newRfqDoorFramesLogisticCost,
          incoterm: newRfqDoorFramesIncoterm,
          handlingFeeRate: newRfqDoorFramesHandlingFeeRate,
          antiDumping: newRfqDoorFramesAntiDumping,
          tariff: newRfqDoorFramesTariff,
        },
      ];
    });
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

  const selectedProject = useMemo(() => {
    return projectsDB.find((p) => p.name === newRfqProjectName) || null;
  }, [projectsDB, newRfqProjectName]);

  const [directBuySlaDays, setDirectBuySlaDays] = useState<DirectBuySlaDays>(2);
  const [isNotifyingDirectBuy, setIsNotifyingDirectBuy] = useState(false);
  const [directBuyNotifiedForKey, setDirectBuyNotifiedForKey] = useState<string | null>(null);

  useEffect(() => {
    setDirectBuySlaDays(recommendDirectBuySlaDays(selectedProject?.urgencyLevel));
    setDirectBuyNotifiedForKey(null);
  }, [newRfqProjectName, newRfqModel, selectedProject?.urgencyLevel]);

  const missingDirectBuyGaps = useMemo<MissingDirectBuyModuleGap[]>(() => {
    if (!newRfqProjectName || !newRfqModel) return [];
    return detectMissingDirectBuyPrices({
      towerModel: newRfqModel,
      steelRequiredT: newRfqSteel,
      steelProvider:
        newRfqSteelAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") ||
        newRfqProvider,
      steelContractId:
        newRfqSteelAllocations.map((a) => a.contractId).filter(Boolean).join(", ") ||
        newRfqContract,
      flangesRequiredSets: newRfqFlanges,
      flangesProvider:
        newRfqFlangesAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") ||
        newRfqFlangesProvider,
      flangesContractId:
        newRfqFlangesAllocations.map((a) => a.contractId).filter(Boolean).join(", ") ||
        newRfqFlangesContract,
      doorFramesRequiredSets: newRfqDoorFrames,
      doorFramesProvider:
        newRfqDoorFramesAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") ||
        newRfqDoorFramesProvider,
      doorFramesContractId:
        newRfqDoorFramesAllocations.map((a) => a.contractId).filter(Boolean).join(", ") ||
        newRfqDoorFramesContract,
      bomItems: newRfqBOM,
      internalsRows: normalizedNewRfqInternals.map((row) => ({
        component: row.component,
        hasPrice: row.hasPrice,
        nordexPriceEur: row.nordexPriceEur,
      })),
    });
  }, [
    newRfqProjectName,
    newRfqModel,
    newRfqSteel,
    newRfqSteelAllocations,
    newRfqProvider,
    newRfqContract,
    newRfqFlanges,
    newRfqFlangesAllocations,
    newRfqFlangesProvider,
    newRfqFlangesContract,
    newRfqDoorFrames,
    newRfqDoorFramesAllocations,
    newRfqDoorFramesProvider,
    newRfqDoorFramesContract,
    newRfqBOM,
    normalizedNewRfqInternals,
  ]);

  const directBuyAlertKey = `${newRfqProjectName}::${newRfqModel}`;

  const selectedProjectTowerLogStatus = useMemo(() => {
    if (!newRfqProjectName) return null;
    const awardedForProject = rfqs.filter(
      (r) => r.project === newRfqProjectName && r.status === "Adjudicado"
    );
    return resolveProjectTowerLogCost({
      projectName: newRfqProjectName,
      projectCode: selectedProject?.id || null,
      qtyTowers: Number(newRfqQty || selectedProject?.qty || 1),
      awardedRfqs: awardedForProject,
      evaluations: towerLogisticsRequests,
    });
  }, [newRfqProjectName, newRfqQty, selectedProject?.id, selectedProject?.qty, rfqs, towerLogisticsRequests]);

  const triggerDirectBuyMissingPriceAlert = async (
    rfqId?: string | null,
    silentIfAlreadyRequested = false
  ) => {
    if (!newRfqProjectName || !newRfqModel || missingDirectBuyGaps.length === 0) return;
    setIsNotifyingDirectBuy(true);
    try {
      const res = await notifyMissingDirectBuyPrices({
        data: {
          projectId: selectedProject?.id || newRfqProjectName,
          projectName: newRfqProjectName,
          rfqId: rfqId ?? null,
          towerModel: newRfqModel,
          urgencyLevel: selectedProject?.urgencyLevel ?? (directBuySlaDays === 1 ? "critical" : "standard"),
          slaDays: directBuySlaDays,
          requestedBy: currentUser?.name || currentUser?.email || "Conversion User",
          requestedByRole: currentUser?.roleTitle || "Conversion",
          gaps: missingDirectBuyGaps.map((g) => ({
            moduleType: g.moduleType,
            missingItems: g.missingItems,
            notes: g.reason,
          })),
        },
      });
      setDirectBuyNotifiedForKey(directBuyAlertKey);
      void refreshNotifications();
      if (res.notifiedModules.length > 0) {
        toast.info(
          `In-app price list update requested (${directBuySlaDays}d SLA): ${res.notifiedModules.join(", ")}`
        );
      } else if (!silentIfAlreadyRequested && res.deduplicatedCount > 0) {
        toast.info("Direct Buy teams were already notified in-app within the last 24h.");
      }
    } catch (err) {
      console.error("Failed to notify Direct Buy stakeholders:", err);
      if (!silentIfAlreadyRequested) {
        toast.error("Could not send in-app notification to Direct Buy stakeholders.");
      }
    } finally {
      setIsNotifyingDirectBuy(false);
    }
  };

  const selectedProjCode = (selectedProject as any)?.projectCode || (selectedProject as any)?.psp || "";

  useEffect(() => {
    if (!newRfqProjectName) {
      setCapaSchedule(null);
      setDeliverySchedulesByManufacturer({});
      return;
    }
    let isMounted = true;
    setIsLoadingCapaSchedule(true);
    getProjectCapaSchedule({
      data: {
        projectName: newRfqProjectName,
        projectCode: selectedProjCode,
      },
    })
      .then((res) => {
        if (isMounted) {
          setCapaSchedule(res);
          setDeliverySchedulesByManufacturer({});
        }
      })
      .catch((err) => {
        console.error("Failed to load Capa Planning schedule:", err);
        if (isMounted) setCapaSchedule(null);
      })
      .finally(() => {
        if (isMounted) setIsLoadingCapaSchedule(false);
      });

    return () => {
      isMounted = false;
    };
  }, [newRfqProjectName, selectedProjCode]);

  const currentDeliveryTm = activeDeliveryTm || newRfqManufacturers[0] || capaSchedule?.supplierName || "Default";

  const totalCapaProjectWtg = useMemo(() => {
    return Number(capaSchedule?.totalWtg) || Number(newRfqQty) || 1;
  }, [capaSchedule?.totalWtg, newRfqQty]);

  const defaultSectionsPerTower = useMemo(() => {
    return Number(capaSchedule?.sectionsPerTower) || 6;
  }, [capaSchedule?.sectionsPerTower]);

  const buildScheduleForTargetWtg = (
    mName: string,
    targetWtg: number,
    baseSchedule: CapaProjectScheduleData | null
  ): CapaProjectScheduleData | null => {
    if (!baseSchedule) return null;
    const totalBaseWtg = Number(baseSchedule.totalWtg) || totalCapaProjectWtg || 1;
    const secPerTower = Number(baseSchedule.sectionsPerTower) || defaultSectionsPerTower;
    const ratio = totalBaseWtg > 0 ? Math.max(0, targetWtg / totalBaseWtg) : 1;

    const scaleWeekly = (entries: WeeklyProductionEntry[], lineTargetSections: number): WeeklyProductionEntry[] => {
      if (!entries || entries.length === 0 || lineTargetSections <= 0) return [];
      const sorted = [...entries].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const out: WeeklyProductionEntry[] = [];
      let remaining = lineTargetSections;
      for (const w of sorted) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, Math.max(1, Number(w.sections) || 0));
        out.push({
          ...w,
          sections: take,
        });
        remaining -= take;
      }
      // If target exceeds baseline weeks, append remaining to last active week
      if (remaining > 0 && out.length > 0) {
        out[out.length - 1].sections += remaining;
      }
      return out;
    };

    const clonedLines = (baseSchedule.lines || []).map((l) => {
      const lSecPerTw = Number(l.sectionsPerTower) || secPerTower;
      const lineWtg = Math.max(0, Math.round((Number(l.totalWtg) || totalBaseWtg) * ratio * 10) / 10);
      const lineTargetSec = Math.round(lineWtg * lSecPerTw);
      const scaledWeeks = scaleWeekly(l.weeklySchedule || [], lineTargetSec);
      return {
        ...l,
        supplierName: mName,
        totalWtg: lineWtg,
        totalSections: scaledWeeks.reduce((s, w) => s + (w.sections || 0), 0),
        firstExwDate: scaledWeeks[0]?.date || l.firstExwDate || null,
        weeklySchedule: scaledWeeks,
      };
    });

    const totalTargetSec = Math.round(targetWtg * secPerTower);
    let combinedWeekly: WeeklyProductionEntry[] = [];

    if (clonedLines.length > 0) {
      const weeklyByDate = new Map<string, WeeklyProductionEntry>();
      for (const l of clonedLines) {
        for (const w of l.weeklySchedule || []) {
          if (!w.date || !w.sections) continue;
          const exist = weeklyByDate.get(w.date);
          if (exist) {
            exist.sections += w.sections;
          } else {
            weeklyByDate.set(w.date, { ...w });
          }
        }
      }
      combinedWeekly = Array.from(weeklyByDate.values()).sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
      );
    } else {
      combinedWeekly = scaleWeekly(baseSchedule.weeklySchedule || [], totalTargetSec);
    }

    return {
      ...baseSchedule,
      supplierName: mName,
      totalWtg: targetWtg,
      totalSections: combinedWeekly.reduce((s, w) => s + (w.sections || 0), 0),
      firstExwDate: combinedWeekly[0]?.date || baseSchedule.firstExwDate || null,
      lines: clonedLines,
      weeklySchedule: combinedWeekly,
    };
  };

  const getAllocatedWtgForManufacturer = (mName: string, index = 0): number => {
    if (capaAllocationMode === "split") {
      if (splitWtgByManufacturer[mName] !== undefined) {
        return splitWtgByManufacturer[mName];
      }
      const count = Math.max(1, newRfqManufacturers.length);
      const baseShare = Math.floor(totalCapaProjectWtg / count);
      const remainder = totalCapaProjectWtg % count;
      return baseShare + (index < remainder ? 1 : 0);
    }
    return Number(deliverySchedulesByManufacturer[mName]?.totalWtg) || totalCapaProjectWtg;
  };

  const getEffectiveScheduleForManufacturer = (mName: string, index = 0): CapaProjectScheduleData | null => {
    if (deliverySchedulesByManufacturer[mName]) {
      return deliverySchedulesByManufacturer[mName];
    }
    if (!capaSchedule) return null;
    if (capaAllocationMode === "split") {
      const allocWtg = getAllocatedWtgForManufacturer(mName, index);
      return buildScheduleForTargetWtg(mName, allocWtg, capaSchedule);
    }
    return {
      ...capaSchedule,
      supplierName: mName,
      lines:
        capaSchedule.lines?.map((l) => ({
          ...l,
          weeklySchedule: (l.weeklySchedule || []).map((w) => ({ ...w })),
        })) || [],
      weeklySchedule: (capaSchedule.weeklySchedule || []).map((w) => ({ ...w })),
    };
  };

  const handleSwitchCapaAllocationMode = (mode: "competitive" | "split") => {
    setCapaAllocationMode(mode);
    if (!capaSchedule) return;
    if (mode === "split") {
      const count = Math.max(1, newRfqManufacturers.length);
      const baseShare = Math.floor(totalCapaProjectWtg / count);
      const remainder = totalCapaProjectWtg % count;
      const nextSplit: Record<string, number> = {};
      const nextSchedules: Record<string, CapaProjectScheduleData> = {};
      newRfqManufacturers.forEach((mName, idx) => {
        const wtgShare = splitWtgByManufacturer[mName] !== undefined
          ? splitWtgByManufacturer[mName]
          : baseShare + (idx < remainder ? 1 : 0);
        nextSplit[mName] = wtgShare;
        const built = buildScheduleForTargetWtg(mName, wtgShare, capaSchedule);
        if (built) nextSchedules[mName] = built;
      });
      setSplitWtgByManufacturer(nextSplit);
      setDeliverySchedulesByManufacturer(nextSchedules);
    } else {
      // Reset to full baseline per manufacturer
      setDeliverySchedulesByManufacturer({});
    }
  };

  const handleUpdateSplitWtg = (mName: string, rawWtg: number) => {
    const clampedWtg = Math.max(0, Math.min(totalCapaProjectWtg, Math.round(rawWtg)));
    const nextSplit = {
      ...splitWtgByManufacturer,
      [mName]: clampedWtg,
    };
    // If exactly 2 manufacturers, auto-balance the second manufacturer to totalCapaProjectWtg
    if (newRfqManufacturers.length === 2) {
      const otherTm = newRfqManufacturers.find((m) => m !== mName);
      if (otherTm) {
        nextSplit[otherTm] = Math.max(0, totalCapaProjectWtg - clampedWtg);
      }
    }
    setSplitWtgByManufacturer(nextSplit);

    if (capaSchedule) {
      setDeliverySchedulesByManufacturer((prev) => {
        const next = { ...prev };
        Object.entries(nextSplit).forEach(([tm, wtg]) => {
          const built = buildScheduleForTargetWtg(tm, wtg, capaSchedule);
          if (built) next[tm] = built;
        });
        return next;
      });
    }
  };

  const currentDeliverySchedule: CapaProjectScheduleData | null = useMemo(() => {
    const idx = Math.max(0, newRfqManufacturers.indexOf(currentDeliveryTm));
    return getEffectiveScheduleForManufacturer(currentDeliveryTm, idx);
  }, [deliverySchedulesByManufacturer, currentDeliveryTm, capaSchedule, capaAllocationMode, splitWtgByManufacturer, newRfqManufacturers]);

  const handleShiftFirstExw = (newDateStr: string) => {
    if (!newDateStr || !newDateStr.match(/^\d{4}-\d{2}-\d{2}$/)) return;
    const cur = currentDeliverySchedule;
    if (!cur || !cur.weeklySchedule || cur.weeklySchedule.length === 0) return;

    const currentFirstDate = cur.firstExwDate || cur.weeklySchedule[0]?.date;
    if (!currentFirstDate) return;

    const parseYMD = (s: string) => {
      const parts = s.split("-").map(Number);
      return Date.UTC(parts[0], parts[1] - 1, parts[2]);
    };

    const oldTime = parseYMD(currentFirstDate);
    const newTime = parseYMD(newDateStr);
    if (isNaN(oldTime) || isNaN(newTime)) return;

    const diffWeeks = Math.round((newTime - oldTime) / (7 * 24 * 60 * 60 * 1000));

    if (diffWeeks === 0) {
      const updated: CapaProjectScheduleData = {
        ...cur,
        firstExwDate: newDateStr,
      };
      setDeliverySchedulesByManufacturer((prev) => ({
        ...prev,
        [currentDeliveryTm]: updated,
      }));
      return;
    }

    const shiftDate = (dStr: string) => {
      const parts = dStr.split("-").map(Number);
      const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + diffWeeks * 7));
      return dt.toISOString().split("T")[0];
    };

    const shiftCw = (cw: number) => {
      let next = (cw + diffWeeks) % 52;
      if (next <= 0) next += 52;
      return next;
    };

    const updated = JSON.parse(JSON.stringify(cur)) as CapaProjectScheduleData;
    updated.firstExwDate = newDateStr;

    if (updated.weeklySchedule) {
      updated.weeklySchedule = updated.weeklySchedule.map((w) => ({
        ...w,
        date: shiftDate(w.date),
        cw: shiftCw(w.cw),
      }));
    }

    if (updated.lines) {
      updated.lines = updated.lines.map((l) => ({
        ...l,
        firstExwDate: l.firstExwDate ? shiftDate(l.firstExwDate) : null,
        weeklySchedule: (l.weeklySchedule || []).map((w) => ({
          ...w,
          date: shiftDate(w.date),
          cw: shiftCw(w.cw),
        })),
      }));
    }

    setDeliverySchedulesByManufacturer((prev) => ({
      ...prev,
      [currentDeliveryTm]: updated,
    }));
  };

  const handleUpdateWeekSections = (towerModel: string, dateStr: string, requestedSections: number) => {
    const cur = currentDeliverySchedule;
    if (!cur) return;

    // Find baseline target for this tower model from capaSchedule (scaled if in split mode)
    const tmIdx = Math.max(0, newRfqManufacturers.indexOf(currentDeliveryTm));
    const mfrTargetWtg = getAllocatedWtgForManufacturer(currentDeliveryTm, tmIdx);
    const splitRatio = capaAllocationMode === "split" && totalCapaProjectWtg > 0
      ? Math.max(0, mfrTargetWtg / totalCapaProjectWtg)
      : 1;
    const targetLine = capaSchedule?.lines?.find((l) => l.towerModel === towerModel);
    const fullTargetSections = targetLine
      ? (Number(targetLine.totalSections) || (Number(targetLine.totalWtg) * Number(targetLine.sectionsPerTower)) || 0)
      : (Number(capaSchedule?.totalSections) || 0);
    const targetSections = Math.round(fullTargetSections * splitRatio);

    const updated = JSON.parse(JSON.stringify(cur)) as CapaProjectScheduleData;

    if (updated.lines && updated.lines.length > 0) {
      const line = updated.lines.find((l) => l.towerModel === towerModel);
      if (line) {
        line.weeklySchedule = line.weeklySchedule || [];
        const existingIdx = line.weeklySchedule.findIndex((w) => w.date === dateStr);

        // Sum sections allocated in OTHER weeks for this tower model
        const otherWeeksSum = line.weeklySchedule.reduce((sum, w, idx) => {
          return idx !== existingIdx ? sum + (w.sections || 0) : sum;
        }, 0);

        // Maximum allowed for this week without exceeding targetSections
        const maxAllowed = Math.max(0, targetSections - otherWeeksSum);
        const newSections = Math.min(Math.max(0, requestedSections), maxAllowed);

        if (existingIdx >= 0) {
          if (newSections > 0) {
            line.weeklySchedule[existingIdx].sections = newSections;
          } else {
            line.weeklySchedule.splice(existingIdx, 1);
          }
        } else if (newSections > 0) {
          const targetW = ganttData?.weeks.find((w) => w.dateStr === dateStr);
          line.weeklySchedule.push({
            col: "",
            cw: targetW?.cw || 1,
            date: dateStr,
            sections: newSections,
            towerModel: line.towerModel,
          });
          line.weeklySchedule.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        }

        line.totalSections = Math.round(line.weeklySchedule.reduce((sum, w) => sum + (w.sections || 0), 0));
        if (line.sectionsPerTower && line.sectionsPerTower > 0) {
          line.totalWtg = Number((line.totalSections / line.sectionsPerTower).toFixed(2));
        }
        line.firstExwDate = line.weeklySchedule[0]?.date || null;
      }
    }

    const weeklyByDate = new Map<string, WeeklyProductionEntry>();
    for (const l of updated.lines || []) {
      for (const w of l.weeklySchedule || []) {
        if (!w.date || !w.sections) continue;
        const exist = weeklyByDate.get(w.date);
        if (exist) {
          exist.sections += w.sections;
        } else {
          weeklyByDate.set(w.date, {
            col: w.col,
            cw: w.cw,
            date: w.date,
            sections: w.sections,
          });
        }
      }
    }

    updated.weeklySchedule = Array.from(weeklyByDate.values()).sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    updated.totalSections = Math.round(updated.weeklySchedule.reduce((sum, w) => sum + (w.sections || 0), 0));
    updated.firstExwDate = updated.weeklySchedule[0]?.date || null;
    if (updated.lines && updated.lines.length > 0) {
      updated.totalWtg = Number(updated.lines.reduce((sum, l) => sum + (l.totalWtg || 0), 0).toFixed(2));
    }

    setDeliverySchedulesByManufacturer((prev) => ({
      ...prev,
      [currentDeliveryTm]: updated,
    }));
  };

  const handleResetToCapaBaseline = (mName: string) => {
    if (!capaSchedule) return;
    const freshCopy: CapaProjectScheduleData = JSON.parse(JSON.stringify(capaSchedule));
    freshCopy.supplierName = mName;
    setDeliverySchedulesByManufacturer((prev) => ({
      ...prev,
      [mName]: freshCopy,
    }));
  };

  const ganttData = useMemo(() => {
    const scheduleToUse = currentDeliverySchedule || capaSchedule;
    if (!scheduleToUse?.weeklySchedule || scheduleToUse.weeklySchedule.length === 0) {
      return null;
    }
    const sorted = [...scheduleToUse.weeklySchedule].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    if (sorted.length === 0) return null;

    const minTime = new Date(sorted[0].date).getTime();
    const maxTime = new Date(sorted[sorted.length - 1].date).getTime();

    const entryMap = new Map<string, (typeof sorted)[0]>();
    sorted.forEach((e) => {
      entryMap.set(e.date, e);
    });

    const weeks: Array<{
      dateStr: string;
      date: Date;
      cw: number;
      sections: number;
      isActive: boolean;
      isExw: boolean;
      cumulativeSections: number;
    }> = [];

    let cur = new Date(minTime);
    const end = new Date(maxTime);
    let cumulative = 0;
    const MIN_VISIBLE_WEEKS = 20;

    while ((cur.getTime() <= end.getTime() + 86400000 || weeks.length < MIN_VISIBLE_WEEKS) && weeks.length < 104) {
      const isoDate = cur.toISOString().split("T")[0];
      const match = entryMap.get(isoDate);
      const sections = match?.sections || 0;
      cumulative += sections;

      const target = new Date(cur.valueOf());
      const dayNr = (cur.getDay() + 6) % 7;
      target.setDate(target.getDate() - dayNr + 3);
      const firstThursday = target.valueOf();
      target.setMonth(0, 1);
      if (target.getDay() !== 4) {
        target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
      }
      const cw = match?.cw || 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);

      const isExw = Boolean(
        scheduleToUse.firstExwDate &&
          (isoDate === scheduleToUse.firstExwDate ||
            (cur.getTime() <= new Date(scheduleToUse.firstExwDate).getTime() &&
              new Date(scheduleToUse.firstExwDate).getTime() < cur.getTime() + 7 * 86400000))
      );

      weeks.push({
        dateStr: isoDate,
        date: new Date(cur),
        cw,
        sections,
        isActive: sections > 0,
        isExw,
        cumulativeSections: cumulative,
      });

      cur = new Date(cur.getTime() + 7 * 24 * 60 * 60 * 1000);
    }

    const months: Array<{ label: string; span: number }> = [];
    weeks.forEach((w) => {
      const mLabel = w.date.toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
      const last = months[months.length - 1];
      if (last && last.label === mLabel) {
        last.span++;
      } else {
        months.push({ label: mLabel, span: 1 });
      }
    });

    const totalPlannedSections =
      Number(scheduleToUse.totalSections) ||
      sorted.reduce((sum, w) => sum + (w.sections || 0), 0) ||
      1;

    const secPerTower = Number(scheduleToUse.sectionsPerTower) || 1;
    let maxBatchSections = 0;
    sorted.forEach((s) => {
      if (s.sections > maxBatchSections) maxBatchSections = s.sections;
    });

    interface TowerModelGanttRow {
      id: string;
      towerModel: string;
      totalWtg: number;
      sectionsPerTower: number;
      totalSections: number;
      targetSections: number;
      unallocatedSections: number;
      firstExwDate: string | null;
      isFirstExw: boolean;
      isFinalLine: boolean;
      weeklyOutputs: Map<number, { sections: number; wtg: string; dateStr: string; cw: number }>;
    }

    const linesToRender = scheduleToUse.lines && scheduleToUse.lines.length > 0
      ? scheduleToUse.lines
      : [{
          id: scheduleToUse.id,
          projectKey: scheduleToUse.projectKey,
          projectId: scheduleToUse.projectId,
          projectName: scheduleToUse.projectName,
          pspElement: scheduleToUse.pspElement,
          towerModel: scheduleToUse.towerModel || "Standard Tower",
          supplierName: scheduleToUse.supplierName,
          firstExwDate: scheduleToUse.firstExwDate,
          totalWtg: scheduleToUse.totalWtg || 1,
          sectionsPerTower: scheduleToUse.sectionsPerTower || 1,
          totalSections: totalPlannedSections,
          weeklySchedule: scheduleToUse.weeklySchedule || [],
        }];

    // Sort lines by their earliest scheduled date
    const sortedLines = [...linesToRender].sort((a, b) => {
      const aFirst = (a.weeklySchedule || []).map((w) => new Date(w.date).getTime()).sort()[0] || 0;
      const bFirst = (b.weeklySchedule || []).map((w) => new Date(w.date).getTime()).sort()[0] || 0;
      return aFirst - bFirst;
    });

    const towerRows: TowerModelGanttRow[] = sortedLines.map((l, lIdx) => {
      const secPerTw = Number(l.sectionsPerTower) || Number(scheduleToUse.sectionsPerTower) || 1;
      const weeklyOutputs = new Map<number, { sections: number; wtg: string; dateStr: string; cw: number }>();

      (l.weeklySchedule || []).forEach((entry) => {
        if (entry.date && entry.sections > 0) {
          const colIdx = weeks.findIndex((w) => w.dateStr === entry.date);
          if (colIdx !== -1) {
            weeklyOutputs.set(colIdx, {
              sections: entry.sections,
              wtg: (entry.sections / secPerTw).toFixed(1),
              dateStr: entry.date,
              cw: entry.cw,
            });
          }
        }
      });

      const isFirstExw = lIdx === 0;
      const isFinalLine = lIdx === sortedLines.length - 1;

      const tmIdx = Math.max(0, newRfqManufacturers.indexOf(currentDeliveryTm));
      const mfrTargetWtg = getAllocatedWtgForManufacturer(currentDeliveryTm, tmIdx);
      const splitRatio = capaAllocationMode === "split" && totalCapaProjectWtg > 0
        ? Math.max(0, mfrTargetWtg / totalCapaProjectWtg)
        : 1;
      const baseLine = capaSchedule?.lines?.find((bl) => bl.towerModel === l.towerModel);
      const fullTargetSections = baseLine
        ? (Number(baseLine.totalSections) || (Number(baseLine.totalWtg) * Number(baseLine.sectionsPerTower)) || 0)
        : (Number(capaSchedule?.totalSections) || 0);
      const targetSections = Math.round(fullTargetSections * splitRatio);

      const currentTotal = Array.from(weeklyOutputs.values()).reduce((sum, o) => sum + o.sections, 0);
      const unallocatedSections = Math.max(0, targetSections - currentTotal);

      return {
        id: l.id || `line-${lIdx}`,
        towerModel: l.towerModel || `Model ${lIdx + 1}`,
        totalWtg: Number(l.totalWtg) || Math.round((currentTotal || 1) / secPerTw),
        sectionsPerTower: secPerTw,
        totalSections: currentTotal,
        targetSections,
        unallocatedSections,
        firstExwDate: l.firstExwDate || null,
        isFirstExw,
        isFinalLine,
        weeklyOutputs,
      };
    });

    return {
      weeks,
      months,
      sorted,
      towerRows,
      totalPlannedSections,
      startDate: sorted[0].date,
      endDate: sorted[sorted.length - 1].date,
      durationWeeks: weeks.length,
      activeWeeksCount: sorted.length,
      maxBatchSections,
    };
  }, [currentDeliverySchedule, capaSchedule]);

  const projectSelectLifecycleCounts = useMemo(() => {
    let active = 0;
    let awarded = 0;
    projectsDB.forEach((p: any) => {
      if (p.isAwarded || p.capaStatus === "awarded") {
        awarded++;
      } else {
        active++;
      }
    });
    return { all: projectsDB.length, active, awarded };
  }, [projectsDB]);

  const filteredProjectsForSelect = useMemo(() => {
    let list = projectsDB;
    if (projectSelectLifecycleFilter === "active") {
      list = list.filter((p: any) => !p.isAwarded && p.capaStatus !== "awarded");
    } else if (projectSelectLifecycleFilter === "awarded") {
      list = list.filter((p: any) => p.isAwarded || p.capaStatus === "awarded");
    }

    if (!projectSearchQuery.trim()) {
      return list.slice(0, 100);
    }
    const normalize = (str: string) =>
      (str || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
    const q = normalize(projectSearchQuery);
    return list
      .filter((p) => {
        const name = normalize(p.name);
        const country = normalize(p.installationCountry || p.country || "");
        const mfr = normalize(p.towerManufacturer || "");
        return name.includes(q) || country.includes(q) || mfr.includes(q);
      })
      .slice(0, 100);
  }, [projectsDB, projectSearchQuery, projectSelectLifecycleFilter]);

  const tmCompatMap = useMemo(() => {
    const map: Record<string, TMCompatibilityResult> = {};
    manufacturers.forEach((m) => {
      map[m.id] = getTMCompatibility(
        m,
        selectedProject,
        steelAllocationRulesDB || [],
        internalsAllocationRulesDB || [],
        flangesContractsDB || [],
        doorFramesContractsDB || [],
        steelContractsDB || [],
        internalsContractsDB || []
      );
    });
    return map;
  }, [
    manufacturers,
    selectedProject,
    steelAllocationRulesDB,
    internalsAllocationRulesDB,
    flangesContractsDB,
    doorFramesContractsDB,
    steelContractsDB,
    internalsContractsDB,
  ]);

  const resolveContractsForManufacturer = useCallback(
    (tmName: string): ManufacturerContractConfig => {
      const matchedCra = CRA_FRAMEWORK_OPTIONS.find((c) =>
        tmName.toLowerCase().includes(c.supplierPattern)
      );
      const autoConversionContract = matchedCra ? matchedCra.id : (newRfqConversionContract || "SPOT");

      const tm = manufacturers.find((m) => m.name.toLowerCase().trim() === tmName.toLowerCase().trim());
      if (!tm) {
        return {
          manufacturerName: tmName,
          steelProvider: newRfqProvider || "ArcelorMittal",
          steelContract: newRfqContract || "",
          steelAllocations: newRfqSteelAllocations.length > 0 ? [...newRfqSteelAllocations] : [],
          isSteelLocked: true,
          flangesProvider: newRfqFlangesProvider || "Iraeta Energy",
          flangesContract: newRfqFlangesContract || "",
          flangesAllocations: newRfqFlangesAllocations.length > 0 ? [...newRfqFlangesAllocations] : [],
          isFlangesLocked: true,
          doorFramesProvider: newRfqDoorFramesProvider || "Mock Door Frames Supplier",
          doorFramesContract: newRfqDoorFramesContract || "",
          doorFramesAllocations: newRfqDoorFramesAllocations.length > 0 ? [...newRfqDoorFramesAllocations] : [],
          isDoorFramesLocked: true,
          internalsProvider: newRfqInternalsProvider || "Lynxeo",
          internalsContract: newRfqInternalsContract || "",
          internalsAllocations: newRfqInternalsAllocations.length > 0 ? [...newRfqInternalsAllocations] : [],
          isInternalsLocked: true,
          conversionContract: autoConversionContract,
          isSowCompliant: false,
        };
      }

      const compat = getTMCompatibility(
        tm,
        selectedProject,
        steelAllocationRulesDB || [],
        internalsAllocationRulesDB || [],
        flangesContractsDB || [],
        doorFramesContractsDB || [],
        steelContractsDB || [],
        internalsContractsDB || []
      );

      const steelContract = compat.steel.contractId || newRfqContract || (steelContractsDB?.[0]?.id || "");
      const steelProvider = compat.steel.supplierName || newRfqProvider || (steelContractsDB?.[0]?.supplierName || "ArcelorMittal");

      const flangesContract = compat.flanges.contractId || newRfqFlangesContract || (flangesContractsDB?.[0]?.id || "");
      const flangesProvider = compat.flanges.supplierName || newRfqFlangesProvider || (flangesContractsDB?.[0]?.supplierName || "Iraeta Energy");

      const doorFramesContract = compat.doorFrames.contractId || newRfqDoorFramesContract || (doorFramesContractsDB?.[0]?.id || "");
      const doorFramesProvider = compat.doorFrames.supplierName || newRfqDoorFramesProvider || (doorFramesContractsDB?.[0]?.supplierName || "Mock Door Frames Supplier");

      const internalsContract = compat.internals.contractId || newRfqInternalsContract || (internalsContractsDB?.[0]?.id || "");
      const internalsProvider = compat.internals.supplierName || newRfqInternalsProvider || (internalsContractsDB?.[0]?.supplierName || "Lynxeo");

      const internalsAllocations: InternalsAllocation[] = isDetailedComponentBreakdown(newRfqInternalsAllocations)
        ? [...newRfqInternalsAllocations]
        : newRfqModel && Array.isArray(internalsPricelistsDB) && internalsPricelistsDB.length > 0
          ? (resolveTowerInternalsForRfq({
              towerModel: newRfqModel,
              towerQty: newRfqQty || 1,
              towerManufacturer: tmName,
              towerManufacturerCountry: tm.country || null,
              projectCountry: selectedProject?.installationCountry || selectedProject?.country || null,
              pricelists: internalsPricelistsDB as unknown as CatalogPricelistOption[],
              logisticsAgreements: (internalsLogisticsDB || []) as unknown as CatalogLogisticsAgreement[],
            }) as InternalsAllocation[])
          : compat.internals.contractId
            ? [
                {
                  id: `int-alloc-${tmName}-${Date.now()}`,
                  supplierName: compat.internals.supplierName,
                  contractId: compat.internals.contractId,
                  packageCategory: getPackageNameForContract(
                    compat.internals.contractId,
                    null,
                    compat.internals.supplierName,
                    0
                  ),
                },
              ]
            : newRfqInternalsAllocations.length > 0
              ? [...newRfqInternalsAllocations]
              : [];

      const steelAllocations: CommodityContractAllocation[] = newRfqSteelAllocations.length > 0
        ? [...newRfqSteelAllocations]
        : [{ id: `steel-${tmName}-${Date.now()}`, supplierName: steelProvider, contractId: steelContract, allocatedQty: newRfqSteel }];
      const flangesAllocations: CommodityContractAllocation[] = newRfqFlangesAllocations.length > 0
        ? [...newRfqFlangesAllocations]
        : [{ id: `flanges-${tmName}-${Date.now()}`, supplierName: flangesProvider, contractId: flangesContract, allocatedQty: newRfqFlanges }];
      const doorFramesAllocations: CommodityContractAllocation[] = newRfqDoorFramesAllocations.length > 0
        ? [...newRfqDoorFramesAllocations]
        : [{ id: `df-${tmName}-${Date.now()}`, supplierName: doorFramesProvider, contractId: doorFramesContract, allocatedQty: newRfqDoorFrames }];

      return {
        manufacturerName: tmName,
        steelProvider,
        steelContract,
        steelAllocations,
        isSteelLocked: true,
        flangesProvider,
        flangesContract,
        flangesAllocations,
        isFlangesLocked: true,
        doorFramesProvider,
        doorFramesContract,
        doorFramesAllocations,
        isDoorFramesLocked: true,
        internalsProvider,
        internalsContract,
        internalsAllocations,
        isInternalsLocked: true,
        conversionContract: autoConversionContract,
        isSowCompliant: Boolean(compat.steel.contractId && compat.flanges.contractId),
      };
    },
    [
      selectedProject,
      steelAllocationRulesDB,
      internalsAllocationRulesDB,
      flangesContractsDB,
      doorFramesContractsDB,
      steelContractsDB,
      internalsContractsDB,
      getPackageNameForContract,
      newRfqProvider,
      newRfqContract,
      newRfqFlangesProvider,
      newRfqFlangesContract,
      newRfqDoorFramesProvider,
      newRfqDoorFramesContract,
      newRfqInternalsProvider,
      newRfqInternalsContract,
      newRfqInternalsAllocations,
      newRfqConversionContract,
    ]
  );

  const applyContractsForManufacturer = useCallback((tmName: string, customConfig?: ManufacturerContractConfig) => {
    setContractsByManufacturer((prev) => {
      const config = customConfig || prev[tmName] || resolveContractsForManufacturer(tmName);
      setNewRfqContract(config.steelContract);
      setNewRfqProvider(config.steelProvider);
      setIsSteelLocked(config.isSteelLocked);
      if (config.steelAllocations && config.steelAllocations.length > 0) {
        setNewRfqSteelAllocations([...config.steelAllocations]);
      }

      setNewRfqFlangesContract(config.flangesContract);
      setNewRfqFlangesProvider(config.flangesProvider);
      setIsFlangesLocked(config.isFlangesLocked);
      if (config.flangesAllocations && config.flangesAllocations.length > 0) {
        setNewRfqFlangesAllocations([...config.flangesAllocations]);
      }

      setNewRfqDoorFramesContract(config.doorFramesContract);
      setNewRfqDoorFramesProvider(config.doorFramesProvider);
      setIsDoorFramesLocked(config.isDoorFramesLocked);
      if (config.doorFramesAllocations && config.doorFramesAllocations.length > 0) {
        setNewRfqDoorFramesAllocations([...config.doorFramesAllocations]);
      }

      setNewRfqInternalsContract(config.internalsContract);
      setNewRfqInternalsProvider(config.internalsProvider);
      setIsInternalsLocked(config.isInternalsLocked);
      setNewRfqInternalsAllocations([...config.internalsAllocations]);

      setNewRfqConversionContract(config.conversionContract || "SPOT");
      if (config.steelPortOfEntry !== undefined) setNewRfqSteelPortOfEntry(config.steelPortOfEntry);
      if (config.steelExchangeRate !== undefined) setNewRfqSteelExchangeRate(config.steelExchangeRate);
      if (config.steelLogisticCost !== undefined) setNewRfqSteelLogisticCost(config.steelLogisticCost);
      if (config.steelIncoterm !== undefined) setNewRfqSteelIncoterm(config.steelIncoterm);
      if (config.steelHandlingFeeRate !== undefined) setNewRfqSteelHandlingFeeRate(config.steelHandlingFeeRate);
      if (config.steelAntiDumping !== undefined) setNewRfqSteelAntiDumping(config.steelAntiDumping);
      if (config.steelTariff !== undefined) setNewRfqSteelTariff(config.steelTariff);
      if (config.flangesPortOfEntry !== undefined) setNewRfqFlangesPortOfEntry(config.flangesPortOfEntry);
      if (config.flangesExchangeRate !== undefined) setNewRfqFlangesExchangeRate(config.flangesExchangeRate);
      if (config.flangesLogisticCost !== undefined) setNewRfqFlangesLogisticCost(config.flangesLogisticCost);
      if (config.flangesIncoterm !== undefined) setNewRfqFlangesIncoterm(config.flangesIncoterm);
      if (config.flangesHandlingFeeRate !== undefined) setNewRfqFlangesHandlingFeeRate(config.flangesHandlingFeeRate);
      if (config.flangesAntiDumping !== undefined) setNewRfqFlangesAntiDumping(config.flangesAntiDumping);
      if (config.flangesTariff !== undefined) setNewRfqFlangesTariff(config.flangesTariff);
      if (config.flangesQuantity !== undefined) {
        setNewRfqFlanges(config.flangesQuantity);
        setNewRfqFlangesStr(String(config.flangesQuantity));
      }
      if (config.doorFramesPortOfEntry !== undefined) setNewRfqDoorFramesPortOfEntry(config.doorFramesPortOfEntry);
      if (config.doorFramesExchangeRate !== undefined) setNewRfqDoorFramesExchangeRate(config.doorFramesExchangeRate);
      if (config.doorFramesLogisticCost !== undefined) setNewRfqDoorFramesLogisticCost(config.doorFramesLogisticCost);
      if (config.doorFramesIncoterm !== undefined) setNewRfqDoorFramesIncoterm(config.doorFramesIncoterm);
      if (config.doorFramesHandlingFeeRate !== undefined) setNewRfqDoorFramesHandlingFeeRate(config.doorFramesHandlingFeeRate);
      if (config.doorFramesAntiDumping !== undefined) setNewRfqDoorFramesAntiDumping(config.doorFramesAntiDumping);
      if (config.doorFramesTariff !== undefined) setNewRfqDoorFramesTariff(config.doorFramesTariff);
      if (config.doorFramesQuantity !== undefined) {
        setNewRfqDoorFrames(config.doorFramesQuantity);
        setNewRfqDoorFramesStr(String(config.doorFramesQuantity));
      }

      return {
        ...prev,
        [tmName]: config,
      };
    });
    setActiveContractTm(tmName);
  }, [resolveContractsForManufacturer]);

  const updateActiveTmContracts = useCallback((updates: Partial<ManufacturerContractConfig>) => {
    setActiveContractTm((currentTm) => {
      const targetTm = currentTm || newRfqManufacturers[0] || "";
      if (targetTm) {
        setContractsByManufacturer((prev) => {
          const current = prev[targetTm] || resolveContractsForManufacturer(targetTm);
          return {
            ...prev,
            [targetTm]: {
              ...current,
              ...updates,
            },
          };
        });
      }
      return currentTm;
    });

    if (updates.steelProvider !== undefined) setNewRfqProvider(updates.steelProvider);
    if (updates.steelContract !== undefined) setNewRfqContract(updates.steelContract);
    if (updates.steelAllocations !== undefined) setNewRfqSteelAllocations(updates.steelAllocations);
    if (updates.isSteelLocked !== undefined) setIsSteelLocked(updates.isSteelLocked);
    if (updates.steelPortOfEntry !== undefined) setNewRfqSteelPortOfEntry(updates.steelPortOfEntry);
    if (updates.steelExchangeRate !== undefined) setNewRfqSteelExchangeRate(updates.steelExchangeRate);
    if (updates.steelLogisticCost !== undefined) setNewRfqSteelLogisticCost(updates.steelLogisticCost);
    if (updates.steelIncoterm !== undefined) setNewRfqSteelIncoterm(updates.steelIncoterm);
    if (updates.steelHandlingFeeRate !== undefined) setNewRfqSteelHandlingFeeRate(updates.steelHandlingFeeRate);
    if (updates.steelAntiDumping !== undefined) setNewRfqSteelAntiDumping(updates.steelAntiDumping);
    if (updates.steelTariff !== undefined) setNewRfqSteelTariff(updates.steelTariff);
    if (updates.flangesProvider !== undefined) setNewRfqFlangesProvider(updates.flangesProvider);
    if (updates.flangesContract !== undefined) setNewRfqFlangesContract(updates.flangesContract);
    if (updates.flangesAllocations !== undefined) setNewRfqFlangesAllocations(updates.flangesAllocations);
    if (updates.isFlangesLocked !== undefined) setIsFlangesLocked(updates.isFlangesLocked);
    if (updates.flangesPortOfEntry !== undefined) setNewRfqFlangesPortOfEntry(updates.flangesPortOfEntry);
    if (updates.flangesExchangeRate !== undefined) setNewRfqFlangesExchangeRate(updates.flangesExchangeRate);
    if (updates.flangesLogisticCost !== undefined) setNewRfqFlangesLogisticCost(updates.flangesLogisticCost);
    if (updates.flangesIncoterm !== undefined) setNewRfqFlangesIncoterm(updates.flangesIncoterm);
    if (updates.flangesHandlingFeeRate !== undefined) setNewRfqFlangesHandlingFeeRate(updates.flangesHandlingFeeRate);
    if (updates.flangesAntiDumping !== undefined) setNewRfqFlangesAntiDumping(updates.flangesAntiDumping);
    if (updates.flangesTariff !== undefined) setNewRfqFlangesTariff(updates.flangesTariff);
    if (updates.flangesQuantity !== undefined) {
      setNewRfqFlanges(updates.flangesQuantity);
      setNewRfqFlangesStr(String(updates.flangesQuantity));
    }
    if (updates.doorFramesProvider !== undefined) setNewRfqDoorFramesProvider(updates.doorFramesProvider);
    if (updates.doorFramesContract !== undefined) setNewRfqDoorFramesContract(updates.doorFramesContract);
    if (updates.doorFramesAllocations !== undefined) setNewRfqDoorFramesAllocations(updates.doorFramesAllocations);
    if (updates.isDoorFramesLocked !== undefined) setIsDoorFramesLocked(updates.isDoorFramesLocked);
    if (updates.doorFramesPortOfEntry !== undefined) setNewRfqDoorFramesPortOfEntry(updates.doorFramesPortOfEntry);
    if (updates.doorFramesExchangeRate !== undefined) setNewRfqDoorFramesExchangeRate(updates.doorFramesExchangeRate);
    if (updates.doorFramesLogisticCost !== undefined) setNewRfqDoorFramesLogisticCost(updates.doorFramesLogisticCost);
    if (updates.doorFramesIncoterm !== undefined) setNewRfqDoorFramesIncoterm(updates.doorFramesIncoterm);
    if (updates.doorFramesHandlingFeeRate !== undefined) setNewRfqDoorFramesHandlingFeeRate(updates.doorFramesHandlingFeeRate);
    if (updates.doorFramesAntiDumping !== undefined) setNewRfqDoorFramesAntiDumping(updates.doorFramesAntiDumping);
    if (updates.doorFramesTariff !== undefined) setNewRfqDoorFramesTariff(updates.doorFramesTariff);
    if (updates.doorFramesQuantity !== undefined) {
      setNewRfqDoorFrames(updates.doorFramesQuantity);
      setNewRfqDoorFramesStr(String(updates.doorFramesQuantity));
    }
    if (updates.internalsProvider !== undefined) setNewRfqInternalsProvider(updates.internalsProvider);
    if (updates.internalsContract !== undefined) setNewRfqInternalsContract(updates.internalsContract);
    if (updates.internalsAllocations !== undefined) setNewRfqInternalsAllocations(updates.internalsAllocations);
    if (updates.isInternalsLocked !== undefined) setIsInternalsLocked(updates.isInternalsLocked);
    if (updates.conversionContract !== undefined) setNewRfqConversionContract(updates.conversionContract);
  }, [newRfqManufacturers, resolveContractsForManufacturer]);

  const handleAddVariant = useCallback((targetKey: string) => {
    if (!targetKey) return;
    const baseManu = targetKey.includes(" [Var.") ? targetKey.split(" [Var.")[0] : targetKey;
    const existingVariants = newRfqManufacturers.filter((n) => n.startsWith(`${baseManu} [Var.`));
    const nextChar = String.fromCharCode(66 + existingVariants.length); // 'B', 'C', etc.
    const newKey = `${baseManu} [Var. ${nextChar}]`;
    const newLabel = `Variant ${nextChar}`;

    const baseConfig = contractsByManufacturer[targetKey] || contractsByManufacturer[baseManu] || resolveContractsForManufacturer(baseManu);
    const newConfig: ManufacturerContractConfig = {
      ...baseConfig,
      manufacturerName: baseManu,
      variantLabel: newLabel,
      variantKey: newKey,
      isVariant: true,
      isSowCompliant: false,
      conversionContract: baseConfig.conversionContract || "SPOT",
    };

    setNewRfqManufacturers((prev) => [...prev, newKey]);
    setContractsByManufacturer((prev) => ({
      ...prev,
      [newKey]: newConfig,
    }));
    setActiveContractTm(newKey);
    applyContractsForManufacturer(newKey, newConfig);
  }, [newRfqManufacturers, contractsByManufacturer, resolveContractsForManufacturer, applyContractsForManufacturer]);

  const handleRemoveVariant = useCallback((variantKey: string) => {
    setNewRfqManufacturers((prev) => prev.filter((k) => k !== variantKey));
    setContractsByManufacturer((prev) => {
      const next = { ...prev };
      delete next[variantKey];
      return next;
    });
    const baseManu = variantKey.includes(" [Var.") ? variantKey.split(" [Var.")[0] : "";
    setActiveContractTm((current) => {
      if (current === variantKey) {
        if (baseManu && newRfqManufacturers.includes(baseManu)) {
          applyContractsForManufacturer(baseManu, contractsByManufacturer[baseManu]);
          return baseManu;
        }
        const remaining = newRfqManufacturers.filter((k) => k !== variantKey);
        if (remaining.length > 0) {
          applyContractsForManufacturer(remaining[0], contractsByManufacturer[remaining[0]]);
          return remaining[0];
        }
        return "";
      }
      return current;
    });
  }, [newRfqManufacturers, contractsByManufacturer, applyContractsForManufacturer]);

  const handleToggleManufacturer = useCallback((mfrName: string) => {
    setNewRfqManufacturers((prev) => {
      const isSelected = prev.some((name) => name === mfrName || name.startsWith(`${mfrName} [Var.`));
      let next: string[];
      if (isSelected) {
        next = prev.filter((name) => name !== mfrName && !name.startsWith(`${mfrName} [Var.`));
      } else {
        next = [...prev, mfrName];
      }

      setContractsByManufacturer((cPrev) => {
        const updated = { ...cPrev };
        if (isSelected) {
          Object.keys(updated).forEach((key) => {
            if (key === mfrName || key.startsWith(`${mfrName} [Var.`)) {
              delete updated[key];
            }
          });
        } else if (!updated[mfrName]) {
          updated[mfrName] = resolveContractsForManufacturer(mfrName);
        }
        return updated;
      });

      const nextActive = next.includes(activeContractTm) ? activeContractTm : (next[0] || "");
      setActiveContractTm(nextActive);
      if (nextActive) {
        applyContractsForManufacturer(nextActive);
      } else if (selectedProject) {
        setNewRfqProvider(selectedProject.steelProvider || "");
        setNewRfqContract(selectedProject.steelContract || "");
        setNewRfqFlangesProvider(selectedProject.flangesProvider || "");
        setNewRfqFlangesContract(selectedProject.flangesContract || "");
        setNewRfqDoorFramesProvider(selectedProject.doorFramesProvider || "");
        setNewRfqDoorFramesContract(selectedProject.doorFramesContract || "");
        setNewRfqInternalsProvider(selectedProject.internalsProvider || "");
        setNewRfqInternalsContract(selectedProject.internalsContract || "");
        if (selectedProject.internalsAllocations && selectedProject.internalsAllocations.length > 0) {
          setNewRfqInternalsAllocations([...selectedProject.internalsAllocations]);
        }
      }
      return next;
    });
  }, [activeContractTm, applyContractsForManufacturer, resolveContractsForManufacturer, selectedProject]);

  // Helper to calculate distinct assigned towers for a given project across RFQ batches and awards
  const getProjectAllocatedTowers = useCallback(
    (projectName: string): number => {
      if (!projectName) return 0;
      const projectRfqs = rfqs.filter(
        (r) => r.project === projectName && r.status !== "Rechazado" && r.status !== "Borrador",
      );
      if (projectRfqs.length === 0) return 0;

      // Awarded RFQs represent committed contracted towers
      const awardedRfqs = projectRfqs.filter((r) => r.status === "Adjudicado");
      const awardedQty = awardedRfqs.reduce((sum, r) => sum + (r.qty || 0), 0);

      // Active unawarded tender RFQs (Pending / Quoted / In Review):
      // When multiple bidders quote the same tender lot, group by batch so they don't multiply
      const pendingRfqs = projectRfqs.filter((r) => r.status !== "Adjudicado");
      const distinctBatches: Record<string, number> = {};

      pendingRfqs.forEach((r) => {
        const key =
          (r as any).batchId ||
          `${r.date || "no-date"}_${r.model || "no-model"}_${r.qty || 0}_${r.partialScopeNotes || ""}`;
        distinctBatches[key] = Math.max(distinctBatches[key] || 0, r.qty || 0);
      });

      const pendingDistinctQty = Object.values(distinctBatches).reduce((sum, q) => sum + q, 0);

      return awardedQty + pendingDistinctQty;
    },
    [rfqs],
  );

  const projectTotalDemand = selectedProject?.qty || 0;
  const projectAlreadyAllocated = useMemo(() => {
    return getProjectAllocatedTowers(newRfqProjectName);
  }, [newRfqProjectName, getProjectAllocatedTowers]);

  const projectRemainingAvailable = Math.max(0, projectTotalDemand - projectAlreadyAllocated);

  const availableModelsForProject = useMemo(() => {
    if (!selectedProject) return [];
    if (selectedProject.towers && selectedProject.towers.length > 0) {
      return selectedProject.towers.map((t) => ({
        ...t,
        count: Math.min(t.count, selectedProject.qty || t.count),
      }));
    }
    return [
      {
        model: selectedProject.model || "Generic",
        count: selectedProject.qty || 1,
        components: selectedProject.towerBOM || [],
      },
    ];
  }, [selectedProject]);

  const currentModelMaxQty = useMemo(() => {
    if (!selectedProject) return 0;
    const match = availableModelsForProject.find((m) => m.model === newRfqModel);
    const modelTotal = match ? match.count : selectedProject.qty;
    return Math.min(modelTotal, projectRemainingAvailable);
  }, [availableModelsForProject, newRfqModel, selectedProject, projectRemainingAvailable]);

  const buildRfqBomItems = (proj: Project, qty: number, steel: number, flanges: number, selectedModelName?: string): RfqItem[] => {
    const bomItems: RfqItem[] = [];
    let index = 1;

    // Steel Heavy Plates, Forged Flanges, and Door Frames are governed exclusively by their dedicated master contract cards above.
    // Determine physical internals components from selected tower model or project fallback
    const towerObj = proj.towers?.find((t) => t.model === selectedModelName);
    const rawBom = (towerObj?.components && towerObj.components.length > 0) ? towerObj.components : (proj.towerBOM || []);
    // Only components intended for Tower Manufacturer (factory scope), strictly excluding Direct to Site components (Anchor Cage, Bolts, MV Cable, Damper)
    const activeTowerBom = rawBom.filter((item: any) => getInternalsComponentDestination(item.name) === "Tower Manufacturer");

    if (activeTowerBom && activeTowerBom.length > 0) {
      for (const item of activeTowerBom) {
        const totalQty = (item.qty || 1) * qty;
        const compCosts =
          proj.internalsCosts?.filter((c) =>
            c.componentName?.toLowerCase() === item.name.toLowerCase() ||
            item.name.toLowerCase().includes(c.componentName?.toLowerCase() || "") ||
            (c.componentName?.toLowerCase() || "").includes(item.name.toLowerCase())
          ) || [];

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
      // Fallback: Populate ALL components from the Internals catalog destined for Tower Manufacturer (Factory delivery, no Direct to Site)
      for (const comp of mfrCatalogComps) {
        const totalQty = qty;
        const compCosts =
          proj.internalsCosts?.filter((c) =>
            c.componentName?.toLowerCase() === comp.name.toLowerCase() ||
            comp.name.toLowerCase().includes(c.componentName?.toLowerCase() || "") ||
            (c.componentName?.toLowerCase() || "").includes(comp.name.toLowerCase())
          ) || [];

        if (compCosts.length > 0) {
          compCosts.forEach((cost) => {
            bomItems.push({
              id: `b${index++}-${Date.now()}`,
              name: `${comp.name} - ${cost.name}`,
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
            name: comp.name,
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
    }

    return bomItems;
  };

  const handleModelChange = (modelName: string) => {
    if (!selectedProject) return;
    const modelObj = availableModelsForProject.find((m) => m.model === modelName);
    const modelTotal = modelObj ? modelObj.count : selectedProject.qty;
    const maxAllowed = Math.min(modelTotal, projectRemainingAvailable);
    const newQty = maxAllowed > 0 ? Math.min(newRfqQty > 0 ? newRfqQty : maxAllowed, maxAllowed) : 0;
    const { netSteelPerTowerMt } = resolvePerModelNetSteelMt({
      modelName,
      towers: selectedProject.towers,
      singleModelProjectTotalSteel: selectedProject.steel,
      singleModelProjectQty: selectedProject.qty,
    });
    const unitFlanges = selectedProject.qty > 0 ? Math.round(selectedProject.flanges / selectedProject.qty) : 1;
    const calculatedSteel = Math.round(netSteelPerTowerMt * newQty);
    const calculatedFlanges = unitFlanges * newQty;

    setNewRfqModel(modelName);
    setNewRfqQty(newQty);
    setNewRfqSteel(calculatedSteel);
    setNewRfqFlanges(calculatedFlanges);
    setNewRfqFlangesStr(calculatedFlanges > 0 ? String(calculatedFlanges) : "");
    setNewRfqDoorFrames(newQty);
    setNewRfqDoorFramesStr(newQty > 0 ? String(newQty) : "");
    setNewRfqSteelAllocations((prev) =>
      prev.length <= 1
        ? [
            {
              id: prev[0]?.id || `steel-${Date.now()}`,
              supplierName: prev[0]?.supplierName || newRfqProvider || "",
              contractId: prev[0]?.contractId || newRfqContract || "",
              allocatedQty: calculatedSteel,
            },
          ]
        : prev
    );
    setNewRfqFlangesAllocations((prev) =>
      prev.length <= 1
        ? [
            {
              id: prev[0]?.id || `flanges-${Date.now()}`,
              supplierName: prev[0]?.supplierName || newRfqFlangesProvider || "",
              contractId: prev[0]?.contractId || newRfqFlangesContract || "",
              allocatedQty: calculatedFlanges,
            },
          ]
        : prev
    );
    setNewRfqDoorFramesAllocations((prev) =>
      prev.length <= 1
        ? [
            {
              id: prev[0]?.id || `df-${Date.now()}`,
              supplierName: prev[0]?.supplierName || newRfqDoorFramesProvider || "",
              contractId: prev[0]?.contractId || newRfqDoorFramesContract || "",
              allocatedQty: newQty,
            },
          ]
        : prev
    );
    setNewRfqBOM(buildRfqBomItems(selectedProject, newQty, calculatedSteel, calculatedFlanges, modelName));
  };

  const handleQtyChange = (qtyInput: number) => {
    if (!selectedProject) return;
    const maxAllowed = currentModelMaxQty;
    if (maxAllowed <= 0) {
      setNewRfqQty(0);
      setNewRfqSteel(0);
      setNewRfqFlanges(0);
      setNewRfqFlangesStr("");
      setNewRfqDoorFrames(0);
      setNewRfqDoorFramesStr("");
      setNewRfqSteelAllocations([]);
      setNewRfqFlangesAllocations([]);
      setNewRfqDoorFramesAllocations([]);
      setNewRfqBOM(buildRfqBomItems(selectedProject, 0, 0, 0, newRfqModel));
      return;
    }
    // Strict clamp: cannot exceed maxAllowed or fall below 1
    const safeQty = Math.min(maxAllowed, Math.max(1, qtyInput));
    const { netSteelPerTowerMt } = resolvePerModelNetSteelMt({
      modelName: newRfqModel,
      towers: selectedProject.towers,
      singleModelProjectTotalSteel: selectedProject.steel,
      singleModelProjectQty: selectedProject.qty,
    });
    const unitFlanges = selectedProject.qty > 0 ? Math.round(selectedProject.flanges / selectedProject.qty) : 1;
    const calculatedSteel = Math.round(netSteelPerTowerMt * safeQty);
    const calculatedFlanges = unitFlanges * safeQty;

    setNewRfqQty(safeQty);
    setNewRfqSteel(calculatedSteel);
    setNewRfqFlanges(calculatedFlanges);
    setNewRfqFlangesStr(calculatedFlanges > 0 ? String(calculatedFlanges) : "");
    setNewRfqDoorFrames(safeQty);
    setNewRfqDoorFramesStr(safeQty > 0 ? String(safeQty) : "");
    setNewRfqSteelAllocations((prev) =>
      prev.length <= 1
        ? [
            {
              id: prev[0]?.id || `steel-${Date.now()}`,
              supplierName: prev[0]?.supplierName || newRfqProvider || "",
              contractId: prev[0]?.contractId || newRfqContract || "",
              allocatedQty: calculatedSteel,
            },
          ]
        : prev
    );
    setNewRfqFlangesAllocations((prev) =>
      prev.length <= 1
        ? [
            {
              id: prev[0]?.id || `flanges-${Date.now()}`,
              supplierName: prev[0]?.supplierName || newRfqFlangesProvider || "",
              contractId: prev[0]?.contractId || newRfqFlangesContract || "",
              allocatedQty: calculatedFlanges,
            },
          ]
        : prev
    );
    setNewRfqDoorFramesAllocations((prev) =>
      prev.length <= 1
        ? [
            {
              id: prev[0]?.id || `df-${Date.now()}`,
              supplierName: prev[0]?.supplierName || newRfqDoorFramesProvider || "",
              contractId: prev[0]?.contractId || newRfqDoorFramesContract || "",
              allocatedQty: safeQty,
            },
          ]
        : prev
    );
    setNewRfqBOM(buildRfqBomItems(selectedProject, safeQty, calculatedSteel, calculatedFlanges, newRfqModel));
  };

  // Pre-fill values if project is selected in Create RFQ
  useEffect(() => {
    if (isResumingDraftRef.current) {
      isResumingDraftRef.current = false;
      return;
    }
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
        const projectAllocated = getProjectAllocatedTowers(newRfqProjectName);
        const remainingTowers = Math.max(0, (proj.qty || 0) - projectAllocated);
        const initialQty = Math.min(firstModel.count, remainingTowers);

        const { netSteelPerTowerMt } = resolvePerModelNetSteelMt({
          modelName: initialModel,
          towers: models,
          singleModelProjectTotalSteel: proj.steel,
          singleModelProjectQty: proj.qty,
        });
        const unitFlanges = proj.qty > 0 ? Math.round(proj.flanges / proj.qty) : 1;
        const calculatedSteel = Math.round(netSteelPerTowerMt * initialQty);
        const calculatedFlanges = unitFlanges * initialQty;

        setNewRfqModel(initialModel);
        setNewRfqQty(initialQty);
        setNewRfqSteel(calculatedSteel);
        setNewRfqFlanges(calculatedFlanges);
        setNewRfqFlangesStr(calculatedFlanges > 0 ? String(calculatedFlanges) : "");
        setNewRfqDoorFrames(initialQty);
        setNewRfqDoorFramesStr(initialQty > 0 ? String(initialQty) : "");
        setNewRfqProvider(proj.steelProvider || "");
        setNewRfqContract(proj.steelContract || "");
        setNewRfqSteelAllocations([
          {
            id: `steel-init-${Date.now()}`,
            supplierName: proj.steelProvider || steelProvidersDB[0] || "",
            contractId: proj.steelContract || "",
            allocatedQty: calculatedSteel,
          },
        ]);
        setIsSteelLocked(true);
        setNewRfqFlangesProvider(proj.flangesProvider || "");
        setNewRfqFlangesContract(proj.flangesContract || "");
        setNewRfqFlangesAllocations([
          {
            id: `flanges-init-${Date.now()}`,
            supplierName: proj.flangesProvider || flangesProvidersDB[0] || "",
            contractId: proj.flangesContract || "",
            allocatedQty: calculatedFlanges,
          },
        ]);
        setIsFlangesLocked(true);
        setNewRfqDoorFramesProvider(proj.doorFramesProvider || "");
        setNewRfqDoorFramesContract(proj.doorFramesContract || "");
        setNewRfqDoorFramesAllocations([
          {
            id: `df-init-${Date.now()}`,
            supplierName: proj.doorFramesProvider || doorFramesProvidersDB[0] || "",
            contractId: proj.doorFramesContract || "",
            allocatedQty: initialQty,
          },
        ]);
        setIsDoorFramesLocked(true);
        setNewRfqInternalsProvider(proj.internalsProvider || "");
        setNewRfqInternalsContract(proj.internalsContract || "");
        const resolvedInitialInternals: InternalsAllocation[] = isDetailedComponentBreakdown(
          proj.internalsAllocations
        )
          ? [...(proj.internalsAllocations || [])]
          : initialModel && Array.isArray(internalsPricelistsDB) && internalsPricelistsDB.length > 0
            ? (resolveTowerInternalsForRfq({
                towerModel: initialModel,
                towerQty: initialQty || 1,
                towerManufacturer: null,
                towerManufacturerCountry: null,
                projectCountry: proj.installationCountry || proj.country || null,
                pricelists: internalsPricelistsDB as unknown as CatalogPricelistOption[],
                logisticsAgreements: (internalsLogisticsDB || []) as unknown as CatalogLogisticsAgreement[],
              }) as InternalsAllocation[])
            : proj.internalsAllocations && proj.internalsAllocations.length > 0
              ? [...proj.internalsAllocations]
              : [];
        setNewRfqInternalsAllocations(resolvedInitialInternals);
        setIsInternalsLocked(true);

        setNewRfqBOM(buildRfqBomItems(proj, initialQty, calculatedSteel, calculatedFlanges, initialModel));

        // Pre-fill Conversion items table
        setNewRfqConversionItems(
          BASE_CONVERSION_ITEMS.map((name, i) => ({
            id: `c${i}-${Date.now()}`,
            name,
          })),
        );

        setNewRfqHandlingFeeRate(proj.handlingFeeRate ?? 0.02);
        setNewRfqDestinationPort(proj.portOfDestination || "");
        setNewRfqPaintingSystem(proj.paintingSystem || "C4");
        setNewRfqTowerTransportCost(proj.towerTransportCost || 0);
      }
    }
  }, [newRfqProjectName, bypassWarning]);

  // Load global TCO catalog stats on mount
  useEffect(() => {
    getTcoCatalogStats()
      .then((st) => setTcoStats(st))
      .catch((err) => console.error("Error loading TCO stats:", err));
  }, []);

  // Synchronize Turbine Configuration Order (TCO) when project changes
  useEffect(() => {
    if (!newRfqProjectName) {
      setProjectTco(null);
      setSelectedTcoRevision("");
      return;
    }
    let isCurrent = true;
    setLoadingTco(true);
    getProjectTco({ data: { projectName: newRfqProjectName } })
      .then((rec) => {
        if (!isCurrent) return;
        setProjectTco(rec);
        if (rec?.tcoFile) {
          setSelectedTcoRevision(rec.tcoFile);
        }
        // Auto-synchronize coating system if explicitly specified in TCO
        if (rec) {
          const normPaint =
            rec.paintingSystemNormalized ??
            normalizeTcoPaintingSystem({
              tcoFile: rec.tcoFile,
              towerBasicsCorrosion: rec.towerBasics?.corrosionProtection,
              towerBasicsComments: rec.towerBasics?.comments,
              specsPaintingSystem: rec.specs?.paintingSystem,
              allowSpecsFallback: true,
            });
          if (normPaint.rfqCode) {
            setNewRfqPaintingSystem(normPaint.rfqCode);
          }
        }
      })
      .catch((err) => console.error("Error loading project TCO:", err))
      .finally(() => {
        if (isCurrent) setLoadingTco(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [newRfqProjectName]);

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

      const updatedCaps = [...capabilities];
      const existingIdx = updatedCaps.findIndex((c) => c.manufacturerId === selectedCapManuId);
      if (existingIdx >= 0) {
        updatedCaps[existingIdx] = {
          ...updatedCaps[existingIdx],
          totalSections: newCapTotalSections,
          assignedSections: newCapAssignedSections,
          supportedModels: newCapModels,
        };
      } else {
        updatedCaps.push({
          manufacturerId: selectedCapManuId,
          totalSections: newCapTotalSections,
          assignedSections: newCapAssignedSections,
          supportedModels: newCapModels,
        });
      }
      setCapabilities(updatedCaps);

      // Persist to database
      await updateConversionCapacity({
        data: {
          manufacturerId: selectedCapManuId,
          sectionsPerYear: newCapTotalSections,
          sectionsPerWeek: Math.round(newCapTotalSections / 52),
          maxThicknessH1500: null,
          maxThicknessH2000: null,
          maxThicknessH2500: null,
          maxThicknessH2700: null,
          maxThicknessH2970: null,
          maxTonnageTon: null,
          maxDiameterM: null,
          roadMaxWeightTon: null,
          roadMaxDiameterMm: null,
          roadMaxLengthM: null,
          canWeldS355Plus: null,
          transportToPort: null,
          distanceToPortKm: null,
          maxTransportLengthBottomM: null,
          maxTransportLengthTopMm: null,
          cuttingTablesQty: null,
          plasmaCuttingRangeMm: null,
          bendingMachinesQty: null,
          blastingCabinsQty: null,
          paintingCabinsQty: null,
          currentLoad: newCapAssignedSections,
          notes: "Updated from Technical Capabilities UI",
        },
      });

      // Reset form
      setSelectedCapManuId("");
      setNewCapTotalSections(100);
      setNewCapAssignedSections(0);
      setNewCapModels([]);
      setIsRegisteringCap(false);
    } catch (err) {
      console.error("Failed to save capacity:", err);
    } finally {
      setIsSubmitting(false);
    }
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
        .reduce((sum, r) => sum + (r.qty || 0), 0);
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
      alert("An error occurred while awarding the offer.");
    }
  };

  // Handle RFQ creation submission � persists to DB
  const handleCreateRfq = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isDispatchingLogistics) return;

    if (isLogisticsOnlyMode(rfqDispatchMode)) {
      const validation = validateTowerLogisticsRequest({
        projectName: newRfqProjectName,
        wtgQty: newRfqQty,
        originManufacturers: newRfqManufacturers,
      });
      if (!validation.valid) {
        alert(validation.error);
        if (!newRfqProjectName || !newRfqQty || newRfqQty <= 0) {
          setRfqModalTab("scope");
        } else {
          setRfqModalTab("manufacturers");
        }
        return;
      }
      setLogisticsDispatchResult(null);
      setIsConfirmLogisticsOpen(true);
      return;
    }

    if (!newRfqProjectName) {
      alert("Please select a project.");
      return;
    }
    if (newRfqManufacturers.length === 0) {
      alert("Please select at least one qualified manufacturer to dispatch the RFQ.");
      return;
    }
    if (currentModelMaxQty <= 0) {
      alert("Cannot dispatch RFQ: this project has 0 remaining available towers (100% allocated).");
      setRfqModalTab("scope");
      return;
    }
    if (!newRfqQty || newRfqQty <= 0) {
      alert("Please enter a valid quantity of towers to quote.");
      setRfqModalTab("scope");
      return;
    }
    const projectMaxTowers = selectedProject?.qty || 0;
    if (projectMaxTowers > 0 && newRfqQty > projectMaxTowers) {
      alert(`Cannot dispatch RFQ: requested quantity (${newRfqQty} WTG) cannot exceed total project volume (${projectMaxTowers} WTG).`);
      setRfqModalTab("scope");
      return;
    }
    if (newRfqQty > currentModelMaxQty) {
      alert(`Cannot dispatch RFQ: requested quantity (${newRfqQty}) exceeds available capacity for this project (${currentModelMaxQty} WTG).`);
      setRfqModalTab("scope");
      return;
    }

    // Open confirmation summary pop-up before dispatching
    setIsConfirmDispatchOpen(true);
  };

  // Executes standalone TOWER LOG request directly to Logistics Team (no TM RFQs created)
  const executeDispatchLogisticsOnly = async () => {
    if (isDispatchingLogistics) return;
    const normalizedOrigins = normalizeBaseManufacturerNames(newRfqManufacturers);
    setIsDispatchingLogistics(true);
    try {
      const res = await dispatchTowerLogisticsRequest({
        data: {
          projectCode: selectedProject?.id || undefined,
          projectName: newRfqProjectName,
          towerModel: newRfqModel || selectedProject?.model || undefined,
          wtgQty: newRfqQty,
          originManufacturers: normalizedOrigins,
          requestedBy: currentUser?.name || currentUser?.email || "Conversion User",
          requestNotes: logisticsRequestNotes.trim() || undefined,
          requestSource: "logistics_only",
          origin: window.location.origin,
        },
      });
      setLogisticsDispatchResult(res);
      refreshTowerLogisticsRequests();
      toast.success(`TOWER LOG request sent for ${res.projectName} (${res.originManufacturers.length} origin factories).`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Failed to dispatch TOWER LOG request: " + msg);
    } finally {
      setIsDispatchingLogistics(false);
    }
  };

  // Executes dispatch of all RFQs after user confirms the pre-dispatch summary
  const executeDispatchRfq = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const tenderBatchId = `BATCH-${Date.now()}-${newRfqProjectName.replace(/[^a-zA-Z0-9]/g, "_")}`;
      const newCreatedRfqs: Rfq[] = [];

    for (let index = 0; index < newRfqManufacturers.length; index++) {
      const manuKey = newRfqManufacturers[index];
      const isVariant = manuKey.includes(" [Var.");
      const baseManuName = isVariant ? manuKey.split(" [Var.")[0] : manuKey;
      const manuObj = manufacturers.find((m) => m.name === baseManuName);

      const hasSiblings = newRfqManufacturers.some((k) => k !== manuKey && (k === baseManuName || k.startsWith(`${baseManuName} [Var.`)));
      const mfrConfig = contractsByManufacturer[manuKey] || resolveContractsForManufacturer(baseManuName);

      let variantLabel: string | undefined = undefined;
      let variantGroupId: string | undefined = undefined;
      if (hasSiblings) {
        variantGroupId = `${tenderBatchId}-${baseManuName.replace(/[^a-zA-Z0-9]/g, "_")}`;
        if (isVariant) {
          const varMatch = manuKey.match(/\[Var\.\s*([^\]]+)\]/);
          variantLabel = mfrConfig.variantLabel || `Variant ${varMatch ? varMatch[1] : "B"}`;
        } else {
          variantLabel = "Variant A (Base)";
        }
      }

      const variantSuffix = isVariant ? `-${manuKey.match(/\[Var\.\s*([^\]]+)\]/)?.[1] || "B"}` : (hasSiblings ? "-A" : "");
      const newId = (editingPendingRfqId && index === 0)
        ? editingPendingRfqId
        : `RFQ-${new Date().getFullYear()}-${String(rfqs.length + 1 + index).padStart(3, "0")}${variantSuffix}`;

      const mfrSteel = (mfrConfig.steelAllocations && mfrConfig.steelAllocations.length > 0)
        ? mfrConfig.steelAllocations
        : newRfqSteelAllocations;
      const mfrFlanges = (mfrConfig.flangesAllocations && mfrConfig.flangesAllocations.length > 0)
        ? mfrConfig.flangesAllocations
        : newRfqFlangesAllocations;
      const mfrDoorFrames = (mfrConfig.doorFramesAllocations && mfrConfig.doorFramesAllocations.length > 0)
        ? mfrConfig.doorFramesAllocations
        : newRfqDoorFramesAllocations;
      const mfrInternals = (mfrConfig.internalsAllocations && mfrConfig.internalsAllocations.length > 0)
        ? mfrConfig.internalsAllocations
        : newRfqInternalsAllocations;

      const mfrEffectiveSchedule = getEffectiveScheduleForManufacturer(manuKey, index);
      const mfrQty =
        capaAllocationMode === "split" && newRfqManufacturers.length > 1
          ? Math.max(1, Number(mfrEffectiveSchedule?.totalWtg) || getAllocatedWtgForManufacturer(manuKey, index) || newRfqQty)
          : newRfqQty;
      const qtyRatio = newRfqQty > 0 ? mfrQty / newRfqQty : 1;
      const mfrSteelTonnage = Math.round(newRfqSteel * qtyRatio);
      const estGrossSteel = computeDefaultGrossSteel(mfrSteelTonnage);
      const mfrFlangesSets = Math.round(newRfqFlanges * qtyRatio);
      const flangeBomItem = newRfqBOM.find((b) => b.type === "flanges");
      const defaultFlangeCur = flangeBomItem?.currency || "EUR";
      const directBuyTotalPerTower = newRfqQty > 0 ? (newRfqBOM.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0) / newRfqQty) : 0;
      const handlingFeeAmountPerTower = directBuyTotalPerTower * (newRfqHandlingFeeRate || 0.02);
      const estTowerCost = Math.round(directBuyTotalPerTower + handlingFeeAmountPerTower + (newRfqTargetConversionPerTower || 65000));
      const estTotalLandedCost = Math.round(estTowerCost + (newRfqTowerTransportCost || 18500));

      const newRfq: Rfq = {
        id: newId,
        project: newRfqProjectName,
        manufacturer: baseManuName,
        status: "Pendiente",
        capable: null,
        date: new Date().toISOString().split("T")[0],
        model: newRfqModel,
        qty: mfrQty,
        steel: mfrSteelTonnage,
        grossSteel: estGrossSteel,
        scrapRate: 3.0,
        flanges: mfrFlangesSets,
        flangeCurrency: defaultFlangeCur,
        flangeExchangeRate: 1.0,
        steelProvider: mfrSteel.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.steelProvider || newRfqProvider,
        steelContract: mfrSteel.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.steelContract || newRfqContract,
        steelContracts: [...mfrSteel],
        flangesProvider: mfrFlanges.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.flangesProvider || newRfqFlangesProvider,
        flangesContract: mfrFlanges.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.flangesContract || newRfqFlangesContract,
        flangesContracts: [...mfrFlanges],
        doorFramesProvider: mfrDoorFrames.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.doorFramesProvider || newRfqDoorFramesProvider,
        doorFramesContract: mfrDoorFrames.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.doorFramesContract || newRfqDoorFramesContract,
        doorFramesContracts: [...mfrDoorFrames],
        internalsProvider: mfrInternals.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.internalsProvider || newRfqInternalsProvider,
        internalsContract: mfrInternals.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.internalsContract || newRfqInternalsContract,
        internalsContracts: [...mfrInternals],
        logisticsCostLadder: 0,
        logisticsCostPlatform: 0,
        logisticsCostLift: 0,
        handlingFeeRate: newRfqHandlingFeeRate,
        handlingFeeAmount: Math.round(handlingFeeAmountPerTower),
        towerTransportCost: newRfqTowerTransportCost,
        destinationPort: newRfqDestinationPort,
        offeredIncoterm: "FCA",
        conversionContract: mfrConfig.conversionContract || newRfqConversionContract || "SPOT",
        discountTerms: "",
        hasDiscount: false,
        paintingSystem: newRfqPaintingSystem,
        partialScopeNotes: newRfqPartialNotes,
        steelPortOfEntry: mfrConfig.steelPortOfEntry || newRfqSteelPortOfEntry,
        steelExchangeRate: mfrConfig.steelExchangeRate ?? newRfqSteelExchangeRate,
        steelLogisticCost: mfrConfig.steelLogisticCost ?? newRfqSteelLogisticCost,
        steelIncoterm: mfrConfig.steelIncoterm || newRfqSteelIncoterm,
        steelHandlingFeeRate: mfrConfig.steelHandlingFeeRate ?? newRfqSteelHandlingFeeRate,
        steelAntiDumping: mfrConfig.steelAntiDumping ?? newRfqSteelAntiDumping,
        steelTariff: mfrConfig.steelTariff || newRfqSteelTariff,
        flangesTariff: newRfqFlangesTariff,
        flangesPortOfEntry: mfrConfig.flangesPortOfEntry || newRfqFlangesPortOfEntry,
        flangesExchangeRate: mfrConfig.flangesExchangeRate ?? newRfqFlangesExchangeRate,
        flangesLogisticCost: mfrConfig.flangesLogisticCost ?? newRfqFlangesLogisticCost,
        flangesIncoterm: mfrConfig.flangesIncoterm || newRfqFlangesIncoterm,
        flangesHandlingFeeRate: mfrConfig.flangesHandlingFeeRate ?? newRfqFlangesHandlingFeeRate,
        flangesAntiDumping: mfrConfig.flangesAntiDumping ?? newRfqFlangesAntiDumping,
        doorFramesTariff: mfrConfig.doorFramesTariff || newRfqDoorFramesTariff,
        doorFramesPortOfEntry: mfrConfig.doorFramesPortOfEntry || newRfqDoorFramesPortOfEntry,
        doorFramesExchangeRate: mfrConfig.doorFramesExchangeRate ?? newRfqDoorFramesExchangeRate,
        doorFramesLogisticCost: mfrConfig.doorFramesLogisticCost ?? newRfqDoorFramesLogisticCost,
        doorFramesIncoterm: mfrConfig.doorFramesIncoterm || newRfqDoorFramesIncoterm,
        doorFramesHandlingFeeRate: mfrConfig.doorFramesHandlingFeeRate ?? newRfqDoorFramesHandlingFeeRate,
        doorFramesAntiDumping: mfrConfig.doorFramesAntiDumping ?? newRfqDoorFramesAntiDumping,
        doorFramesQuantity: mfrConfig.doorFramesQuantity ?? newRfqDoorFrames,
        towerCost: estTowerCost,
        totalLandedCost: estTotalLandedCost,
        sections: [...newRfqSections],
        consolidatedBOM: [...newRfqBOM],
        conversionItems: [...newRfqConversionItems],
        batchId: tenderBatchId,
        variantLabel,
        variantGroupId,
        includeLogistics: shouldDispatchLogisticsForRfq(rfqDispatchMode),
      };

      // Persist to database
      try {
        const createRes = await createConversionRfq({
          data: {
            id: newId,
            project: newRfqProjectName,
            manufacturerId: manuObj?.id,
            manufacturerName: baseManuName,
            variantLabel: variantLabel ?? null,
            variantGroupId: variantGroupId ?? null,
            model: newRfqModel,
            qty: mfrQty,
            steelTonnage: mfrSteelTonnage,
            grossSteelTonnage: estGrossSteel,
            flangesTonnage: mfrFlangesSets,
            flangeCurrency: defaultFlangeCur,
            flangeExchangeRate: 1.0,
            steelProvider: mfrSteel.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.steelProvider || newRfqProvider,
            steelContract: mfrSteel.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.steelContract || newRfqContract,
            steelContracts: mfrSteel,
            steelPortOfEntry: mfrConfig.steelPortOfEntry || newRfqSteelPortOfEntry,
            steelExchangeRate: mfrConfig.steelExchangeRate ?? newRfqSteelExchangeRate,
            steelLogisticCost: mfrConfig.steelLogisticCost ?? newRfqSteelLogisticCost,
            steelIncoterm: mfrConfig.steelIncoterm || newRfqSteelIncoterm,
            steelHandlingFeeRate: mfrConfig.steelHandlingFeeRate ?? newRfqSteelHandlingFeeRate,
            steelAntiDumping: mfrConfig.steelAntiDumping ?? newRfqSteelAntiDumping,
            steelTariff: mfrConfig.steelTariff || newRfqSteelTariff,
            flangesProvider: mfrFlanges.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.flangesProvider || newRfqFlangesProvider,
            flangesContract: mfrFlanges.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.flangesContract || newRfqFlangesContract,
            flangesContracts: mfrFlanges,
            doorFramesProvider: mfrDoorFrames.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.doorFramesProvider || newRfqDoorFramesProvider,
            doorFramesContract: mfrDoorFrames.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.doorFramesContract || newRfqDoorFramesContract,
            doorFramesContracts: mfrDoorFrames,
            internalsProvider: mfrInternals.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.internalsProvider || newRfqInternalsProvider,
            internalsContract: mfrInternals.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.internalsContract || newRfqInternalsContract,
            internalsContracts: mfrInternals,
            conversionContract: mfrConfig.conversionContract || newRfqConversionContract || "SPOT",
            handlingFeeRate: newRfqHandlingFeeRate,
            handlingFeeAmount: Math.round(handlingFeeAmountPerTower),
            towerTransportCost: newRfqTowerTransportCost,
            destinationPort: newRfqDestinationPort,
            offeredIncoterm: "FCA",
            discountTerms: null,
            hasDiscount: false,
            paintingSystem: newRfqPaintingSystem,
            partialScopeNotes: newRfqPartialNotes,
            includeLogistics: shouldDispatchLogisticsForRfq(rfqDispatchMode),
            bomItems: newRfqBOM.map((b) => {
              let assignedContractId = null;
              if (b.type === "steel") assignedContractId = mfrConfig.steelContract || newRfqContract;
              else if (b.type === "flanges") assignedContractId = mfrConfig.flangesContract || newRfqFlangesContract;
              else if (b.type === "doorframes") assignedContractId = mfrConfig.doorFramesContract || newRfqDoorFramesContract;
              else if (b.type === "internals") {
                const matched = mfrInternals.find((a) =>
                  a.packageCategory && (b.name.toLowerCase().includes(a.packageCategory.toLowerCase()) || a.packageCategory.toLowerCase().includes(b.name.toLowerCase()))
                );
                assignedContractId = matched ? matched.contractId : (mfrInternals[0]?.contractId || mfrConfig.internalsContract || newRfqInternalsContract);
              }
              return {
                ...b,
                assignedContractId,
              };
            }) as any,
            conversionItems: newRfqConversionItems,
          },
        });
        if (createRes?.conversionContract) {
          newRfq.conversionContract = createRes.conversionContract;
        }
        if (createRes?.drawingSnapshot !== undefined) {
          newRfq.drawingSnapshot = createRes.drawingSnapshot;
          newRfq.drawingSummary = createRes.drawingSummary ?? null;
        }
        if (createRes?.snapshotsFrozen) {
          newRfq.isSnapshotFrozen = true;
        }
        if (createRes?.prefillMatchTier) {
          newRfq.prefillMatchTier = createRes.prefillMatchTier;
          newRfq.prefillSourceRfqId = createRes.prefillSourceRfqId;
          newRfq.prefillSourceProject = createRes.prefillSourceProject;
          newRfq.prefillSourceDate = createRes.prefillSourceDate;
          if (createRes.conversionItems && createRes.conversionItems.length > 0) {
            newRfq.conversionItems = createRes.conversionItems;
            const prefilledConvTotal = createRes.conversionItems.reduce((acc: number, c: any) => acc + (Number(c.cost) || 0), 0);
            if (prefilledConvTotal > 0) {
              const directBuy = (newRfq.consolidatedBOM || []).reduce((acc: number, b: any) => acc + (Number(b.totalPrice) || 0), 0);
              const fee = directBuy * (newRfq.handlingFeeRate || 0.02);
              newRfq.towerCost = directBuy + fee + prefilledConvTotal;
              newRfq.totalLandedCost = newRfq.towerCost + (newRfq.towerTransportCost || 0);
            }
          }
        }
        if (createRes?.updatedExisting) {
          if (createRes?.supplierNotified) {
            toast.success(`${newId} updated — Supplier notified that their active portal link reflects the updated scope.`);
          } else {
            toast.success(`${newId} scope updated successfully.`);
          }
        }
        const overrideEntries: Array<{
          componentType: OverrideComponentType;
          originalSummary: string;
          finalSummary: string;
          reason: string;
          changeSummary: string;
        }> = [];
        if (pendingRfqOverrides.steel) {
          const finalSummary = formatContractSnapshotSummary({
            provider: mfrSteel.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.steelProvider || newRfqProvider,
            contract: mfrSteel.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.steelContract || newRfqContract,
            incoterm: mfrConfig.steelIncoterm || newRfqSteelIncoterm,
          });
          overrideEntries.push({
            componentType: "steel",
            originalSummary: pendingRfqOverrides.steel.originalSummary,
            finalSummary,
            reason: pendingRfqOverrides.steel.reason,
            changeSummary: `${pendingRfqOverrides.steel.originalSummary} → ${finalSummary}`,
          });
        }
        if (pendingRfqOverrides.flanges) {
          const finalSummary = formatContractSnapshotSummary({
            provider: mfrFlanges.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.flangesProvider || newRfqFlangesProvider,
            contract: mfrFlanges.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.flangesContract || newRfqFlangesContract,
            incoterm: mfrConfig.flangesIncoterm || newRfqFlangesIncoterm,
          });
          overrideEntries.push({
            componentType: "flanges",
            originalSummary: pendingRfqOverrides.flanges.originalSummary,
            finalSummary,
            reason: pendingRfqOverrides.flanges.reason,
            changeSummary: `${pendingRfqOverrides.flanges.originalSummary} → ${finalSummary}`,
          });
        }
        if (pendingRfqOverrides.door_frames) {
          const finalSummary = formatContractSnapshotSummary({
            provider: mfrDoorFrames.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.doorFramesProvider || newRfqDoorFramesProvider,
            contract: mfrDoorFrames.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.doorFramesContract || newRfqDoorFramesContract,
            incoterm: mfrConfig.doorFramesIncoterm || newRfqDoorFramesIncoterm,
          });
          overrideEntries.push({
            componentType: "door_frames",
            originalSummary: pendingRfqOverrides.door_frames.originalSummary,
            finalSummary,
            reason: pendingRfqOverrides.door_frames.reason,
            changeSummary: `${pendingRfqOverrides.door_frames.originalSummary} → ${finalSummary}`,
          });
        }
        if (pendingRfqOverrides.internals) {
          const finalSummary = formatContractSnapshotSummary({
            provider: mfrInternals.map((a) => a.supplierName).filter(Boolean).join(", ") || mfrConfig.internalsProvider || newRfqInternalsProvider,
            contract: mfrInternals.map((a) => a.contractId).filter(Boolean).join(", ") || mfrConfig.internalsContract || newRfqInternalsContract,
          });
          overrideEntries.push({
            componentType: "internals",
            originalSummary: pendingRfqOverrides.internals.originalSummary,
            finalSummary,
            reason: pendingRfqOverrides.internals.reason,
            changeSummary: `${pendingRfqOverrides.internals.originalSummary} → ${finalSummary}`,
          });
        }
        if (overrideEntries.length > 0) {
          finalizeRfqOverrides({
            data: {
              rfqId: newId,
              projectId: newRfqProjectName,
              projectName: newRfqProjectName,
              manufacturerName: baseManuName,
              changedBy: currentUser?.name || currentUser?.email || "Conversion User",
              changedByRole: currentUser?.roleTitle || "Conversion",
              overrides: overrideEntries,
            },
          })
            .then((res) => {
              if (res?.createdOverrides?.length > 0) {
                setOverrideNotifications((prev) => [...res.createdOverrides, ...prev]);
              }
            })
            .catch(console.error);
        }
        newCreatedRfqs.push(newRfq);
      } catch (err) {
        console.error("Failed to save RFQ:", err);
        // Still add to local state so user sees it even if DB fails
        newCreatedRfqs.push(newRfq);
      }
    }

    if (newCreatedRfqs.length > 0 && missingDirectBuyGaps.length > 0) {
      void triggerDirectBuyMissingPriceAlert(newCreatedRfqs[0].id, true);
    }

    if (activeDraftId) {
      try {
        await deleteConversionRfq({ data: { rfqId: activeDraftId } });
      } catch (err) {
        console.error("Failed to delete draft:", err);
      }
    }

    setRfqs((prev) => {
      const idToReplace = activeDraftId || editingPendingRfqId;
      const filtered = idToReplace ? prev.filter((r) => r.id !== idToReplace) : prev;
      return [...newCreatedRfqs, ...filtered];
    });

    // Reset form states
    setActiveDraftId(null);
    setEditingPendingRfqId(null);
    setPendingRfqOverrides({});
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
    setNewRfqFlangesStr("");
    setNewRfqFlangesPortOfEntry("Rotterdam / Bilbao Port");
    setNewRfqFlangesExchangeRate(1.0);
    setNewRfqFlangesLogisticCost(0);
    setNewRfqFlangesIncoterm("FCA");
    setNewRfqFlangesHandlingFeeRate(0.02);
    setNewRfqFlangesAntiDumping(0.0);
    setNewRfqDoorFrames(0);
    setNewRfqDoorFramesStr("");
    setNewRfqDoorFramesPortOfEntry("Rotterdam / Bilbao Port");
    setNewRfqDoorFramesExchangeRate(1.0);
    setNewRfqDoorFramesLogisticCost(0);
    setNewRfqDoorFramesIncoterm("FCA");
    setNewRfqDoorFramesHandlingFeeRate(0.02);
    setNewRfqDoorFramesAntiDumping(0.0);
    setNewRfqDoorFramesTariff("");
    setNewRfqSteelAllocations([]);
    setNewRfqFlangesAllocations([]);
    setNewRfqDoorFramesAllocations([]);
    setNewRfqBOM([]);
    setNewRfqConversionItems([]);
    setNewRfqHandlingFeeRate(0.02);
    setNewRfqTowerTransportCost(0);
    setNewRfqDestinationPort("");
    setNewRfqConversionContract("SPOT");
    setNewRfqPartialNotes("");
    setNewRfqSteelPortOfEntry("Rotterdam / Bilbao Port");
    setNewRfqSteelExchangeRate(1.0);
    setNewRfqSteelLogisticCost(200.0);
    setNewRfqSteelIncoterm("FCA");
    setNewRfqSteelHandlingFeeRate(0.02);
    setNewRfqSteelAntiDumping(0.0);
    setNewRfqSteelTariff("");
    setNewRfqFlangesTariff("");
    setRfqModalTab("scope");
    setBypassWarning(false);
    setIncompleteProjectWarning(null);
    setReminderSent(false);
    setIsConfirmDispatchOpen(false);
    setIsCreatingRfq(false);
    } finally { setIsSubmitting(false); }
  };

  const hydrateRfqWorkbench = (rfq: Rfq) => {
    isResumingDraftRef.current = true;
    setNewRfqProjectName(rfq.project || "");
    setNewRfqModel(rfq.model || "");
    setNewRfqQty(rfq.qty || 0);
    setNewRfqSteel(rfq.steel || 0);
    setNewRfqFlanges(rfq.flanges || 0);
    setNewRfqFlangesStr(rfq.flanges ? String(rfq.flanges) : "");
    setNewRfqProvider(rfq.steelProvider || "");
    setNewRfqContract(rfq.steelContract || "");
    setNewRfqSteelPortOfEntry(rfq.steelPortOfEntry || "Rotterdam / Bilbao Port");
    setNewRfqSteelExchangeRate(rfq.steelExchangeRate ?? 1.0);
    setNewRfqSteelLogisticCost(rfq.steelLogisticCost ?? 200.0);
    setNewRfqSteelIncoterm(rfq.steelIncoterm || "FCA");
    setNewRfqSteelHandlingFeeRate(rfq.steelHandlingFeeRate ?? 0.02);
    setNewRfqSteelAntiDumping(rfq.steelAntiDumping ?? 0.0);
    setNewRfqSteelTariff(rfq.steelTariff || "");
    setNewRfqFlangesProvider(rfq.flangesProvider || "");
    setNewRfqFlangesContract(rfq.flangesContract || "");
    setNewRfqFlangesPortOfEntry(rfq.flangesPortOfEntry || "Rotterdam / Bilbao Port");
    setNewRfqFlangesExchangeRate(rfq.flangesExchangeRate ?? 1.0);
    setNewRfqFlangesLogisticCost(rfq.flangesLogisticCost ?? 0);
    setNewRfqFlangesIncoterm(rfq.flangesIncoterm || "FCA");
    setNewRfqFlangesHandlingFeeRate(rfq.flangesHandlingFeeRate ?? 0.02);
    setNewRfqFlangesAntiDumping(rfq.flangesAntiDumping ?? 0.0);
    setNewRfqFlangesTariff(rfq.flangesTariff || "");
    setNewRfqDoorFramesProvider(rfq.doorFramesProvider || "");
    setNewRfqDoorFramesContract(rfq.doorFramesContract || "");
    setNewRfqDoorFramesPortOfEntry(rfq.doorFramesPortOfEntry || "Rotterdam / Bilbao Port");
    setNewRfqDoorFramesExchangeRate(rfq.doorFramesExchangeRate ?? 1.0);
    setNewRfqDoorFramesLogisticCost(rfq.doorFramesLogisticCost ?? 0);
    setNewRfqDoorFramesIncoterm(rfq.doorFramesIncoterm || "FCA");
    setNewRfqDoorFramesHandlingFeeRate(rfq.doorFramesHandlingFeeRate ?? 0.02);
    setNewRfqDoorFramesAntiDumping(rfq.doorFramesAntiDumping ?? 0.0);
    setNewRfqDoorFramesTariff(rfq.doorFramesTariff || "");
    const dfQty = Number(rfq.doorFramesQuantity ?? (rfq.consolidatedBOM?.find((b) => b.type === "doorframes")?.qty ?? 0)) || 0;
    setNewRfqDoorFrames(dfQty);
    setNewRfqDoorFramesStr(dfQty > 0 ? String(dfQty) : "");
    setNewRfqInternalsProvider(rfq.internalsProvider || "");
    setNewRfqInternalsContract(rfq.internalsContract || "");
    if (rfq.internalsContracts && Array.isArray(rfq.internalsContracts) && rfq.internalsContracts.length > 0) {
      setNewRfqInternalsAllocations(rfq.internalsContracts);
    }
    if (rfq.steelContracts && Array.isArray(rfq.steelContracts) && rfq.steelContracts.length > 0) {
      setNewRfqSteelAllocations(rfq.steelContracts);
    } else if (rfq.steelProvider || rfq.steelContract) {
      setNewRfqSteelAllocations([{ id: `steel-${Date.now()}`, supplierName: rfq.steelProvider || "", contractId: rfq.steelContract || "", allocatedQty: rfq.steel || 0 }]);
    }
    if (rfq.flangesContracts && Array.isArray(rfq.flangesContracts) && rfq.flangesContracts.length > 0) {
      setNewRfqFlangesAllocations(rfq.flangesContracts);
    } else if (rfq.flangesProvider || rfq.flangesContract) {
      setNewRfqFlangesAllocations([{ id: `flanges-${Date.now()}`, supplierName: rfq.flangesProvider || "", contractId: rfq.flangesContract || "", allocatedQty: rfq.flanges || 0 }]);
    }
    if (rfq.doorFramesContracts && Array.isArray(rfq.doorFramesContracts) && rfq.doorFramesContracts.length > 0) {
      setNewRfqDoorFramesAllocations(rfq.doorFramesContracts);
    } else if (rfq.doorFramesProvider || rfq.doorFramesContract) {
      setNewRfqDoorFramesAllocations([{ id: `df-${Date.now()}`, supplierName: rfq.doorFramesProvider || "", contractId: rfq.doorFramesContract || "", allocatedQty: dfQty }]);
    }
    if (rfq.manufacturer && rfq.manufacturer !== "Draft (Pending Supplier)") {
      const mfrs = rfq.manufacturer.split(",").map((s) => s.trim()).filter(Boolean);
      setNewRfqManufacturers(mfrs);
    } else {
      setNewRfqManufacturers([]);
    }
    setNewRfqDestinationPort(rfq.destinationPort || "");
    setNewRfqConversionContract(rfq.conversionContract || "SPOT");
    setNewRfqPaintingSystem(rfq.paintingSystem || "C4");
    setNewRfqPartialNotes(rfq.partialScopeNotes || "");
    setNewRfqHandlingFeeRate(rfq.handlingFeeRate || 0.02);
    setNewRfqTowerTransportCost(rfq.towerTransportCost || 0);
    setNewRfqFlangesTariff(rfq.flangesTariff || "");
    if (rfq.consolidatedBOM && rfq.consolidatedBOM.length > 0) {
      setNewRfqBOM([...rfq.consolidatedBOM]);
    }
    if (rfq.conversionItems && rfq.conversionItems.length > 0) {
      setNewRfqConversionItems([...rfq.conversionItems]);
    }
    setRfqModalTab("scope");
    setIsCreatingRfq(true);
  };

  const handleResumeDraft = (rfq: Rfq) => {
    setEditingPendingRfqId(null);
    setActiveDraftId(rfq.id);
    hydrateRfqWorkbench(rfq);
  };

  const handleEditPendingRfq = (rfq: Rfq) => {
    setActiveDraftId(null);
    setEditingPendingRfqId(rfq.id);
    setSelectedRfq(null);
    hydrateRfqWorkbench(rfq);
  };

  const handleDuplicateRfq = (rfq: Rfq) => {
    setActiveDraftId(null);
    setEditingPendingRfqId(null);
    setSelectedRfq(null);
    hydrateRfqWorkbench(rfq);
  };

  const handleSaveDraft = async () => {
    if (!newRfqProjectName) {
      alert("Please select a project before saving as a draft.");
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const draftId = activeDraftId || `DRAFT-${Date.now().toString().slice(-6)}`;
      const manuNames = newRfqManufacturers.length > 0 ? newRfqManufacturers.join(", ") : "Draft (Pending Supplier)";
      const manuObj = newRfqManufacturers.length > 0 ? manufacturers.find((m) => m.name === newRfqManufacturers[0]) : null;

      const estGrossSteel = Math.round(newRfqSteel * 1.03);
      const flangeBomItem = newRfqBOM.find((b) => b.type === "flanges");
      const defaultFlangeCur = flangeBomItem?.currency || "EUR";
      const directBuyTotalPerTower = newRfqQty > 0 ? (newRfqBOM.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0) / newRfqQty) : 0;
      const handlingFeeAmountPerTower = directBuyTotalPerTower * (newRfqHandlingFeeRate || 0.02);
      const estTowerCost = Math.round(directBuyTotalPerTower + handlingFeeAmountPerTower + (newRfqTargetConversionPerTower || 65000));
      const estTotalLandedCost = Math.round(estTowerCost + (newRfqTowerTransportCost || 18500));

      const draftRfq: Rfq = {
        id: draftId,
        project: newRfqProjectName,
        manufacturer: manuNames,
        manufacturerId: manuObj?.id,
        status: "Borrador",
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
        steelProvider: newRfqSteelAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqProvider,
        steelContract: newRfqSteelAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqContract,
        steelContracts: [...newRfqSteelAllocations],
        steelPortOfEntry: newRfqSteelPortOfEntry,
        steelExchangeRate: newRfqSteelExchangeRate,
        steelLogisticCost: newRfqSteelLogisticCost,
        steelIncoterm: newRfqSteelIncoterm,
        steelHandlingFeeRate: newRfqSteelHandlingFeeRate,
        steelAntiDumping: newRfqSteelAntiDumping,
        steelTariff: newRfqSteelTariff,
        flangesProvider: newRfqFlangesAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqFlangesProvider,
        flangesContract: newRfqFlangesAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqFlangesContract,
        flangesContracts: [...newRfqFlangesAllocations],
        doorFramesProvider: newRfqDoorFramesAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqDoorFramesProvider,
        doorFramesContract: newRfqDoorFramesAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqDoorFramesContract,
        doorFramesContracts: [...newRfqDoorFramesAllocations],
        ...buildInternalsSummaryFields(
          newRfqInternalsAllocations,
          newRfqInternalsProvider,
          newRfqInternalsContract
        ),
        internalsContracts: [...newRfqInternalsAllocations],
        logisticsCostLadder: 0,
        logisticsCostPlatform: 0,
        logisticsCostLift: 0,
        handlingFeeRate: newRfqHandlingFeeRate,
        handlingFeeAmount: Math.round(handlingFeeAmountPerTower),
        towerTransportCost: newRfqTowerTransportCost,
        destinationPort: newRfqDestinationPort,
        offeredIncoterm: "FCA",
        conversionContract: newRfqConversionContract || "SPOT",
        discountTerms: "",
        hasDiscount: false,
        paintingSystem: newRfqPaintingSystem,
        partialScopeNotes: newRfqPartialNotes,
        flangesTariff: newRfqFlangesTariff,
        flangesPortOfEntry: newRfqFlangesPortOfEntry,
        flangesExchangeRate: newRfqFlangesExchangeRate,
        flangesLogisticCost: newRfqFlangesLogisticCost,
        flangesIncoterm: newRfqFlangesIncoterm,
        flangesHandlingFeeRate: newRfqFlangesHandlingFeeRate,
        flangesAntiDumping: newRfqFlangesAntiDumping,
        doorFramesTariff: newRfqDoorFramesTariff,
        doorFramesPortOfEntry: newRfqDoorFramesPortOfEntry,
        doorFramesExchangeRate: newRfqDoorFramesExchangeRate,
        doorFramesLogisticCost: newRfqDoorFramesLogisticCost,
        doorFramesIncoterm: newRfqDoorFramesIncoterm,
        doorFramesHandlingFeeRate: newRfqDoorFramesHandlingFeeRate,
        doorFramesAntiDumping: newRfqDoorFramesAntiDumping,
        doorFramesQuantity: newRfqDoorFrames,
        towerCost: estTowerCost,
        totalLandedCost: estTotalLandedCost,
        sections: [...newRfqSections],
        consolidatedBOM: [...newRfqBOM],
        conversionItems: [...newRfqConversionItems],
      };

      await createConversionRfq({
        data: {
          id: draftId,
          project: newRfqProjectName,
          manufacturerId: manuObj?.id,
          manufacturerName: manuNames,
          status: "Borrador",
          model: newRfqModel,
          qty: newRfqQty,
          steelTonnage: newRfqSteel,
          grossSteelTonnage: estGrossSteel,
          flangesTonnage: newRfqFlanges,
          flangeCurrency: defaultFlangeCur,
          flangeExchangeRate: 1.0,
          steelPortOfEntry: newRfqSteelPortOfEntry,
          steelExchangeRate: newRfqSteelExchangeRate,
          steelLogisticCost: newRfqSteelLogisticCost,
          steelIncoterm: newRfqSteelIncoterm,
          steelHandlingFeeRate: newRfqSteelHandlingFeeRate,
          steelAntiDumping: newRfqSteelAntiDumping,
          steelTariff: newRfqSteelTariff,
          steelProvider: newRfqSteelAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqProvider,
          steelContract: newRfqSteelAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqContract,
          steelContracts: newRfqSteelAllocations,
          flangesProvider: newRfqFlangesAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqFlangesProvider,
          flangesContract: newRfqFlangesAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqFlangesContract,
          flangesContracts: newRfqFlangesAllocations,
          doorFramesProvider: newRfqDoorFramesAllocations.map((a) => a.supplierName).filter(Boolean).join(", ") || newRfqDoorFramesProvider,
          doorFramesContract: newRfqDoorFramesAllocations.map((a) => a.contractId).filter(Boolean).join(", ") || newRfqDoorFramesContract,
          doorFramesContracts: newRfqDoorFramesAllocations,
          ...buildInternalsSummaryFields(
            newRfqInternalsAllocations,
            newRfqInternalsProvider,
            newRfqInternalsContract
          ),
          internalsContracts: newRfqInternalsAllocations,
          conversionContract: newRfqConversionContract || "SPOT",
          handlingFeeRate: newRfqHandlingFeeRate,
          handlingFeeAmount: Math.round(handlingFeeAmountPerTower),
          towerTransportCost: newRfqTowerTransportCost,
          destinationPort: newRfqDestinationPort,
          offeredIncoterm: "FCA",
          discountTerms: null,
          hasDiscount: false,
          paintingSystem: newRfqPaintingSystem,
          partialScopeNotes: newRfqPartialNotes,
          bomItems: newRfqBOM,
          conversionItems: newRfqConversionItems,
        },
      });

      if (missingDirectBuyGaps.length > 0) {
        void triggerDirectBuyMissingPriceAlert(draftId, true);
      }

      setRfqs((prev) => {
        const filtered = prev.filter((r) => r.id !== draftId);
        return [draftRfq, ...filtered];
      });

      setIsCreatingRfq(false);
      setActiveDraftId(null);
    } catch (err: any) {
      console.error("Error saving draft:", err);
      alert(`Error saving draft: ${err.message || err}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAttemptCloseSheet = () => {
    if (newRfqProjectName) {
      setIsUnsavedChangesDialogOpen(true);
    } else {
      setIsCreatingRfq(false);
      setActiveDraftId(null);
      setEditingPendingRfqId(null);
    }
  };

  const handleDiscardAndClose = () => {
    setIsUnsavedChangesDialogOpen(false);
    setIsCreatingRfq(false);
    setActiveDraftId(null);
    setEditingPendingRfqId(null);
    setNewRfqProjectName("");
    setNewRfqManufacturers([]);
    setNewRfqProvider("");
    setNewRfqContract("");
    setNewRfqFlangesProvider("");
    setNewRfqFlangesContract("");
    setNewRfqDoorFramesProvider("");
    setNewRfqDoorFramesContract("");
    setNewRfqInternalsProvider("");
    setNewRfqInternalsContract("");
    setNewRfqInternalsAllocations([]);
    setNewRfqModel("");
    setNewRfqQty(0);
    setNewRfqSteel(0);
    setNewRfqFlanges(0);
    setNewRfqFlangesStr("");
    setNewRfqDoorFrames(0);
    setNewRfqDoorFramesStr("");
    setNewRfqDoorFramesPortOfEntry("Rotterdam / Bilbao Port");
    setNewRfqDoorFramesExchangeRate(1.0);
    setNewRfqDoorFramesLogisticCost(0);
    setNewRfqDoorFramesIncoterm("FCA");
    setNewRfqDoorFramesHandlingFeeRate(0.02);
    setNewRfqDoorFramesAntiDumping(0.0);
    setNewRfqDoorFramesTariff("");
    setNewRfqSteelAllocations([]);
    setNewRfqFlangesAllocations([]);
    setNewRfqDoorFramesAllocations([]);
    setNewRfqBOM([]);
    setNewRfqConversionItems([]);
    setNewRfqPartialNotes("");
  };

  const handleSaveDraftAndClose = async () => {
    setIsUnsavedChangesDialogOpen(false);
    await handleSaveDraft();
  };

  const handleOpenNewRfq = (
    preselectedProjectName?: string,
    initialMode: RfqDispatchMode = "tm_and_logistics"
  ) => {
    setActiveDraftId(null);
    setEditingPendingRfqId(null);
    setRfqDispatchMode(initialMode);
    setLogisticsRequestNotes("");
    setLogisticsDispatchResult(null);
    setIsConfirmLogisticsOpen(false);
    setNewRfqProjectName(preselectedProjectName || "");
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
    setNewRfqFlangesStr("");
    setNewRfqDoorFrames(0);
    setNewRfqDoorFramesStr("");
    setNewRfqDoorFramesPortOfEntry("Rotterdam / Bilbao Port");
    setNewRfqDoorFramesExchangeRate(1.0);
    setNewRfqDoorFramesLogisticCost(0);
    setNewRfqDoorFramesIncoterm("FCA");
    setNewRfqDoorFramesHandlingFeeRate(0.02);
    setNewRfqDoorFramesAntiDumping(0.0);
    setNewRfqDoorFramesTariff("");
    setNewRfqSteelAllocations([]);
    setNewRfqFlangesAllocations([]);
    setNewRfqDoorFramesAllocations([]);
    setNewRfqBOM([]);
    setNewRfqConversionItems([]);
    setNewRfqHandlingFeeRate(0.02);
    setNewRfqTowerTransportCost(0);
    setNewRfqDestinationPort("");
    setNewRfqConversionContract("SPOT");
    setNewRfqPartialNotes("");
    setNewRfqSteelTariff("");
    setNewRfqFlangesTariff("");
    setRfqModalTab("scope");
    setBypassWarning(false);
    setIncompleteProjectWarning(null);
    setReminderSent(false);
    setIsCreatingRfq(true);
  };

  // Active contracts filtered by selected provider
  const filteredContracts = steelContractsDB.filter(
    (c) => c.status === "active" && (newRfqProvider ? c.supplierName === newRfqProvider : true),
  );

  // Steel Contract Details (read-only reference values coming from the selected steel contract).
  // Independent from the editable "Additional Parameters" fields of the RFQ.
  const selectedSteelContract = steelContractsDB.find((c) => c.id === newRfqContract);
  const steelContractBasePrice: number =
    selectedSteelContract?.currencies?.find((p: any) => p.type === "Base Price")?.basePrice ||
    selectedSteelContract?.currencies?.[0]?.basePrice ||
    0;
  const steelContractTotalSurcharges: number =
    selectedSteelContract?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
  const formatEur = (n: number): string =>
    `€${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const filteredFlangesContracts = flangesContractsDB.filter(
    (c) => c.status === "active" && (newRfqFlangesProvider ? c.supplierName === newRfqFlangesProvider : true),
  );

  // Flanges Contract Details (read-only reference values coming from the selected flanges contract).
  const selectedFlangeContract = flangesContractsDB.find(
    (c: any) => c.id === newRfqFlangesContract || c.contractName === newRfqFlangesContract,
  );
  const rawFlangeBasePrice: number = Number(selectedFlangeContract?.currencies?.[0]?.basePrice) || 0;
  const flangePricePerSet: number = rawFlangeBasePrice > 0
    ? (rawFlangeBasePrice <= 10 ? rawFlangeBasePrice * 50000 : (rawFlangeBasePrice <= 1000 ? rawFlangeBasePrice * 50 : rawFlangeBasePrice))
    : 75000;
  const flangeContractTotalSurcharges: number =
    selectedFlangeContract?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
  const filteredDoorFramesContracts = doorFramesContractsDB.filter(
    (c) => c.status === "active" && (newRfqDoorFramesProvider ? c.supplierName === newRfqDoorFramesProvider : true),
  );

  // Door Frames Contract Details (read-only reference values coming from the selected door frames contract).
  const selectedDoorFrameContract = doorFramesContractsDB.find(
    (c: any) => c.id === newRfqDoorFramesContract || c.contractName === newRfqDoorFramesContract,
  );
  const rawDoorFrameBasePrice: number = Number(selectedDoorFrameContract?.currencies?.[0]?.basePrice) || 0;
  const doorFramePricePerSet: number = rawDoorFrameBasePrice > 0 ? rawDoorFrameBasePrice : 3500;
  const doorFrameContractTotalSurcharges: number =
    selectedDoorFrameContract?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;

  const filteredInternalsContracts = internalsContractsDB.filter(
    (c) => c.status === "active" && (newRfqInternalsProvider ? c.supplierName === newRfqInternalsProvider : true),
  );

  const totalAllocatedSteel = useMemo(() => {
    return newRfqSteelAllocations.reduce((sum, a) => sum + (Number(a.allocatedQty) || 0), 0);
  }, [newRfqSteelAllocations]);

  const totalAllocatedFlanges = useMemo(() => {
    return newRfqFlangesAllocations.reduce((sum, a) => sum + (Number(a.allocatedQty) || 0), 0);
  }, [newRfqFlangesAllocations]);

  const totalAllocatedDoorFrames = useMemo(() => {
    return newRfqDoorFramesAllocations.reduce((sum, a) => sum + (Number(a.allocatedQty) || 0), 0);
  }, [newRfqDoorFramesAllocations]);

  const totalSteelEstimatedCost = useMemo(() => {
    const list = newRfqSteelAllocations.length > 0
      ? newRfqSteelAllocations
      : [{ id: "fallback", supplierName: newRfqProvider, contractId: newRfqContract, allocatedQty: newRfqSteel, logisticCost: newRfqSteelLogisticCost }];
    return Math.round(
      list.reduce((sum, alloc) => {
        const c = steelContractsDB.find((sc) => sc.id === alloc.contractId || sc.contractName === alloc.contractId);
        const base = c?.currencies?.find((p: any) => p.type === "Base Price")?.basePrice || c?.currencies?.[0]?.basePrice || steelContractBasePrice;
        const surcharges = c?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
        const qty = Number(alloc.allocatedQty) || (list.length === 1 ? newRfqSteel : 0);
        const logistic = alloc.logisticCost !== undefined ? alloc.logisticCost : Number(newRfqSteelLogisticCost || 0);
        return sum + qty * (base + surcharges + logistic);
      }, 0)
    );
  }, [newRfqSteelAllocations, steelContractsDB, steelContractBasePrice, newRfqSteelLogisticCost, newRfqSteel, newRfqProvider, newRfqContract]);

  const totalFlangesEstimatedCost = useMemo(() => {
    const list = newRfqFlangesAllocations.length > 0
      ? newRfqFlangesAllocations
      : [{ id: "fallback", supplierName: newRfqFlangesProvider, contractId: newRfqFlangesContract, allocatedQty: newRfqFlanges, logisticCost: newRfqFlangesLogisticCost }];
    return Math.round(
      list.reduce((sum, alloc) => {
        const c = flangesContractsDB.find((fc: any) => fc.id === alloc.contractId || fc.contractName === alloc.contractId);
        const rawBase = Number(c?.currencies?.[0]?.basePrice) || 0;
        const pricePerSet = rawBase > 0 ? (rawBase <= 10 ? rawBase * 50000 : (rawBase <= 1000 ? rawBase * 50 : rawBase)) : flangePricePerSet;
        const surcharges = c?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
        const qty = Number(alloc.allocatedQty) || (list.length === 1 ? newRfqFlanges : 0);
        const logistic = alloc.logisticCost !== undefined ? alloc.logisticCost : Number(newRfqFlangesLogisticCost || 0);
        return sum + qty * (pricePerSet + surcharges + logistic);
      }, 0)
    );
  }, [newRfqFlangesAllocations, flangesContractsDB, flangePricePerSet, newRfqFlangesLogisticCost, newRfqFlanges, newRfqFlangesProvider, newRfqFlangesContract]);

  const totalDoorFramesEstimatedCost = useMemo(() => {
    const list = newRfqDoorFramesAllocations.length > 0
      ? newRfqDoorFramesAllocations
      : [{ id: "fallback", supplierName: newRfqDoorFramesProvider, contractId: newRfqDoorFramesContract, allocatedQty: newRfqDoorFrames, logisticCost: newRfqDoorFramesLogisticCost }];
    return Math.round(
      list.reduce((sum, alloc) => {
        const c = doorFramesContractsDB.find((df: any) => df.id === alloc.contractId || df.contractName === alloc.contractId);
        const rawBase = Number(c?.currencies?.[0]?.basePrice) || 0;
        const pricePerSet = rawBase > 0 ? rawBase : doorFramePricePerSet;
        const surcharges = c?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
        const qty = Number(alloc.allocatedQty) || (list.length === 1 ? newRfqDoorFrames : 0);
        const logistic = alloc.logisticCost !== undefined ? alloc.logisticCost : Number(newRfqDoorFramesLogisticCost || 0);
        return sum + qty * (pricePerSet + surcharges + logistic);
      }, 0)
    );
  }, [newRfqDoorFramesAllocations, doorFramesContractsDB, doorFramePricePerSet, newRfqDoorFramesLogisticCost, newRfqDoorFrames, newRfqDoorFramesProvider, newRfqDoorFramesContract]);

  // Master Ports Catalog Handlers & Memos (Option 2)
  const projectCountryName = selectedProject?.installationCountry || selectedProject?.country || "";

  const recommendedPorts = useMemo(() => {
    if (!projectCountryName) return [];
    const countryLower = projectCountryName.toLowerCase();
    return masterPorts.filter((p) => p.country.toLowerCase() === countryLower);
  }, [masterPorts, projectCountryName]);

  const filteredPorts = useMemo(() => {
    if (!portSearchTerm.trim()) return masterPorts;
    const term = portSearchTerm.toLowerCase();
    return masterPorts.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.country.toLowerCase().includes(term) ||
        (p.unlocode && p.unlocode.toLowerCase().includes(term))
    );
  }, [masterPorts, portSearchTerm]);

  const handleSelectPort = (portName: string) => {
    setNewRfqDestinationPort(portName);
    setIsPortComboboxOpen(false);
    setPortSearchTerm("");
  };

  const handleOpenNewPortDialog = (prefillName = "") => {
    const projCountry = selectedProject?.installationCountry || selectedProject?.country || "";
    let defaultRegion: DischargePort["region"] = "Europe";
    if (projCountry === "Canada" || projCountry === "United States") defaultRegion = "North America";
    else if (projCountry === "Brazil") defaultRegion = "South America";
    else if (projCountry === "Australia") defaultRegion = "Asia-Pacific";

    setNewPortForm({
      name: prefillName ? normalizePortName(prefillName) : "",
      country: projCountry,
      unlocode: "",
      region: defaultRegion,
    });
    setNewPortFormError("");
    setIsNewPortDialogOpen(true);
  };

  const handleSaveNewPort = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPortForm.name.trim()) {
      setNewPortFormError("Port name is required.");
      return;
    }
    const result = registerNewDischargePort({
      name: newPortForm.name,
      country: newPortForm.country || "Global",
      unlocode: newPortForm.unlocode,
      region: newPortForm.region,
    });

    if (result.alreadyExists) {
      setNewPortFormError(`Port already exists in master catalog as "${result.port.name}" (${result.port.unlocode || result.port.country}).`);
      return;
    }

    const updated = getAllDischargePorts();
    setMasterPorts(updated);
    setNewRfqDestinationPort(result.port.name);
    setIsNewPortDialogOpen(false);
    setIsPortComboboxOpen(false);
    setPortSearchTerm("");
  };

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
      subtitle={
        isRfqTab
          ? "Tower fabrication sourcing, quote comparison & dual-award allocation"
          : t("conversion.subtitle")
      }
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
              onClick={() => setShowOverrideAuditDrawer(true)}
              className="h-8 px-3 text-xs flex items-center gap-1.5 border-border hover:bg-muted/50"
            >
              <History className="h-3.5 w-3.5 text-primary" />
              <span>Contract Change Log</span>
              {overrideNotifications.length > 0 && (
                <Badge variant="secondary" className="ml-1 font-mono font-semibold px-1.5 py-0 text-[10px]">
                  {overrideNotifications.length}
                </Badge>
              )}
            </Button>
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
              onClick={() => handleOpenNewRfq()}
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
                        onClick={() => handleOpenNewRfq()}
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
            const parseRfqDateMs = (dateStr?: string): number => {
              if (!dateStr) return 0;
              const direct = Date.parse(dateStr);
              if (!isNaN(direct)) return direct;
              const parts = dateStr.split(/[-/]/);
              if (parts.length === 3 && parts[2].length === 4) {
                const d = parseInt(parts[0], 10);
                const m = parseInt(parts[1], 10) - 1;
                const y = parseInt(parts[2], 10);
                const dt = new Date(y, m, d);
                if (!isNaN(dt.getTime())) return dt.getTime();
              }
              return 0;
            };

            const projectGroups = filteredRfqs.reduce(
              (acc, rfq) => {
                if (!acc[rfq.project]) acc[rfq.project] = [];
                acc[rfq.project].push(rfq);
                return acc;
              },
              {} as Record<string, any[]>,
            );

            // Sort each project's offers from newest to oldest
            Object.keys(projectGroups).forEach((proj) => {
              projectGroups[proj].sort((a, b) => parseRfqDateMs(b.date) - parseRfqDateMs(a.date));
            });

            const manufacturerGroups = filteredRfqs.reduce(
              (acc, rfq) => {
                const manu = rfq.manufacturer || "Unassigned Manufacturer";
                if (!acc[manu]) acc[manu] = [];
                acc[manu].push(rfq);
                return acc;
              },
              {} as Record<string, any[]>,
            );

            // Sort each manufacturer's quotes from newest to oldest
            Object.keys(manufacturerGroups).forEach((manu) => {
              manufacturerGroups[manu].sort((a, b) => parseRfqDateMs(b.date) - parseRfqDateMs(a.date));
            });

            const allProjectKeys = Object.keys(projectGroups);
            const allManufacturerKeys = Object.keys(manufacturerGroups).sort((a, b) => a.localeCompare(b));

            const isProjectMode = rfqGroupBy === "project";
            const activeGroupKeys = isProjectMode ? allProjectKeys : allManufacturerKeys;
            const activeExpandedState = isProjectMode ? expandedProjects : expandedManufacturers;
            const setActiveExpandedState = isProjectMode ? setExpandedProjects : setExpandedManufacturers;

            const isAllExpanded =
              activeGroupKeys.length > 0 && activeGroupKeys.every((k) => activeExpandedState[k]);

            const handleToggleExpandAll = () => {
              if (isAllExpanded) {
                setActiveExpandedState({});
              } else {
                const nextState: Record<string, boolean> = {};
                activeGroupKeys.forEach((k) => {
                  nextState[k] = true;
                });
                setActiveExpandedState(nextState);
              }
            };

            const awardedCount = allRfqs.filter((r) => r.status === "Adjudicado").length;
            const draftRfqsCount = allRfqs.filter((r) => r.status === "Borrador").length;
            const submittedQuotesRfqCount = allRfqs.filter(
              (r) =>
                (r.quoteVersionCount ?? 0) > 0 ||
                Boolean(r.submittedAt) ||
                r.status === "Cotizado" ||
                r.status === "Adjudicado"
            ).length;

            return (
              <>
                {/* 1. COMPACT KPI & FILTER STRIP */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-1.5 px-3 rounded-lg border border-border/80 bg-muted/20 backdrop-blur-sm shrink-0">
                  {/* Status Pills */}
                  <div className="flex items-center gap-1 flex-wrap">
                    <button
                      type="button"
                      onClick={() => { setShowSubmittedQuotesView(false); setShowTowerLogView(false); setRfqFilter("all"); setFilterStatus("all"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        !showSubmittedQuotesView && !showTowerLogView && rfqFilter === "all" && filterStatus === "all"
                          ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      All ({allRfqs.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowSubmittedQuotesView(false); setShowTowerLogView(false); setRfqFilter("pending"); setFilterStatus("all"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        !showSubmittedQuotesView && !showTowerLogView && rfqFilter === "pending"
                          ? "bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      Pending ({pendingRfqsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowSubmittedQuotesView(false); setShowTowerLogView(false); setRfqFilter("all"); setFilterStatus("Cotizado"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        !showSubmittedQuotesView && !showTowerLogView && filterStatus === "Cotizado"
                          ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      Quoted ({acceptedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowSubmittedQuotesView(false); setShowTowerLogView(false); setRfqFilter("all"); setFilterStatus("Adjudicado"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        !showSubmittedQuotesView && !showTowerLogView && filterStatus === "Adjudicado"
                          ? "bg-primary/20 text-primary border border-primary/30 font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      Awarded ({awardedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowSubmittedQuotesView(false); setShowTowerLogView(false); setRfqFilter("all"); setFilterStatus("Borrador"); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all ${
                        !showSubmittedQuotesView && !showTowerLogView && filterStatus === "Borrador"
                          ? "bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/30 font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                      }`}
                    >
                      Drafts ({draftRfqsCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowTowerLogView(false); setShowSubmittedQuotesView(true); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 ${
                        showSubmittedQuotesView
                          ? "bg-[#0D3A6B] text-white shadow-xs font-semibold"
                          : "text-[#0D3A6B] dark:text-blue-300 border border-[#0D3A6B]/30 hover:bg-[#0D3A6B]/10"
                      }`}
                      title="Overview of all officially submitted supplier quotations and retained previous versions"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Submitted Quotes ({submittedQuotesRfqCount})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowSubmittedQuotesView(false); setShowTowerLogView(true); }}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 ${
                        showTowerLogView
                          ? "bg-[#0D3A6B] text-white shadow-xs font-semibold"
                          : "text-[#0D3A6B] dark:text-blue-300 border border-[#0D3A6B]/30 hover:bg-[#0D3A6B]/10"
                      }`}
                      title="Standalone and RFQ-linked TOWER LOG transport cost requests sent to the Logistics team"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      <span>Tower Log ({towerLogisticsRequests.length})</span>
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

                    {/* Group By Filter Toggle */}
                    <div className="flex items-center rounded-md border border-border/80 bg-background/80 p-0.5 text-xs shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setRfqGroupBy("project")}
                        className={`flex items-center gap-1.5 h-6 px-2.5 rounded text-[11px] font-medium transition-all ${
                          isProjectMode
                            ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                        }`}
                        title="Group offers by Project"
                      >
                        <Building2 className="h-3 w-3" />
                        <span>By Project</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRfqGroupBy("manufacturer")}
                        className={`flex items-center gap-1.5 h-6 px-2.5 rounded text-[11px] font-medium transition-all ${
                          !isProjectMode
                            ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                        }`}
                        title="Group offers by Tower Manufacturer"
                      >
                        <Factory className="h-3 w-3" />
                        <span>By Tower Manufacturer</span>
                      </button>
                    </div>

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

                {/* 2. MAIN TABLE CARD, SUBMITTED QUOTATIONS OVERVIEW, OR TOWER LOG VIEW */}
                {showTowerLogView ? (
                  <Card className="flex-1 min-h-0 flex flex-col bg-card/60 border border-border/80 shadow-sm rounded-lg overflow-hidden">
                    <TowerLogisticsRequestsPanel
                      requests={towerLogisticsRequests}
                      loading={isLoadingTowerLogistics}
                      searchQuery={filterProject}
                      onRefresh={refreshTowerLogisticsRequests}
                      onNewLogisticsRequest={() => handleOpenNewRfq(undefined, "logistics_only")}
                      onCreateTmRfqForProject={(projectName) => handleOpenNewRfq(projectName, "tm_only")}
                    />
                  </Card>
                ) : showSubmittedQuotesView ? (
                  <SubmittedQuotationsOverviewTable
                    versions={submittedQuotations}
                    loading={isLoadingSubmittedQuotes}
                    searchQuery={filterProject}
                    onInspectVersion={(rfqId, versionNumber) => {
                      const targetRfq = rfqs.find((r) => r.id === rfqId);
                      if (!targetRfq) {
                        toast.error(`RFQ ${rfqId} not found in current list.`);
                        return;
                      }
                      pendingInspectVersionRef.current = versionNumber;
                      setSelectedRfq(targetRfq);
                    }}
                  />
                ) : (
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
                            {isProjectMode ? "Project / Supplier" : "Tower Manufacturer / Project"}
                          </TableHead>
                          <TableHead className="w-32 text-center text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                            Volume
                          </TableHead>
                          <TableHead className="w-32 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1" title="RFQ Issue Date and Elapsed Aging in Days">
                            Issued & Aging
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
                        {activeGroupKeys.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                              No RFQs match your filter criteria.
                            </TableCell>
                          </TableRow>
                        ) : isProjectMode ? (
                          allProjectKeys.map((projectName) => {
                            const groupRfqs = projectGroups[projectName];
                            const proj = projectsDB.find((p) => p.name === projectName);
                            const totalQty =
                              proj?.qty || groupRfqs.reduce((max, r) => Math.max(max, r.qty), 0);
                             const awardedQty = groupRfqs
                              .filter((r) => r.status === "Adjudicado")
                              .reduce((sum, r) => sum + (r.qty || 0), 0);
                            const isExpanded = !!expandedProjects[projectName];

                            const hasPending = groupRfqs.some((r) => r.status === "Pendiente");
                            const hasReview = groupRfqs.some((r) => r.status === "En Revisión");
                            const hasQuoted = groupRfqs.some((r) => r.status === "Cotizado");
                            const isFullyAwarded = awardedQty >= totalQty && totalQty > 0;
                            const isPartiallyAwarded = awardedQty > 0 && awardedQty < totalQty;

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
                                      {proj?.assignedGsm && (
                                        <Badge
                                          variant="outline"
                                          className="text-[10px] py-0 px-1.5 h-4.5 gap-1 bg-background/80 border-border/70 text-foreground font-medium shrink-0"
                                          title={
                                            proj.gsmManualOverride
                                              ? "Responsible GSM (Manual Overrule)"
                                              : "Responsible GSM (Country Rule)"
                                          }
                                        >
                                          <User className="h-2.5 w-2.5 text-primary" />
                                          <span>{proj.assignedGsm}</span>
                                          {proj.gsmManualOverride && (
                                            <span className="text-[9px] text-amber-500 font-bold" title="Manual Overrule">•</span>
                                          )}
                                        </Badge>
                                      )}
                                      {proj?.model && (
                                        <span className="text-[10px] text-muted-foreground font-mono bg-background/80 px-1.5 py-0.2 rounded border border-border/60">
                                          {proj.model}
                                        </span>
                                      )}
                                      {proj?.drawingSummary && (
                                        <span
                                          className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-[#0D3A6B] dark:text-blue-300 bg-[#0D3A6B]/10 px-1.5 py-0.2 rounded border border-[#0D3A6B]/20"
                                          title={`Engineering Drawing: ${proj.drawingSummary}`}
                                        >
                                          Drw: {proj.drawingSummary}
                                        </span>
                                      )}
                                      {groupRfqs.some((r) => r.catalogUpdateAlert?.hasAnyUpdate) && (
                                        <Badge
                                          variant="outline"
                                          className="text-[9.5px] py-0 px-1.5 h-4.5 gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold"
                                          title="One or more dispatched RFQs in this project have a newer TCO or Drawing Number in the master catalog"
                                        >
                                          <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                          Catalog Updated
                                        </Badge>
                                      )}
                                      <span className="text-[10px] font-normal text-muted-foreground bg-background px-1.5 py-0.2 rounded-full border border-border">
                                        {groupRfqs.length} {groupRfqs.length === 1 ? "offer" : "offers"}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-1 text-center">
                                    <Badge
                                      variant="outline"
                                      className="text-[10.5px] py-0 px-2 h-5 font-mono bg-primary/5 text-primary border-primary/20 font-semibold"
                                    >
                                      {totalQty} WTG
                                    </Badge>
                                  </TableCell>
                                  <TableCell colSpan={3} className="py-1">
                                    <div className="flex items-center justify-center gap-1.5">
                                      {isFullyAwarded ? (
                                        <Badge
                                          className="bg-emerald-600 text-white border-transparent text-[9.5px] py-0 h-4.5 font-semibold"
                                        >
                                          Fully Awarded ({awardedQty}/{totalQty})
                                        </Badge>
                                      ) : isPartiallyAwarded ? (
                                        <Badge
                                          variant="outline"
                                          className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[9.5px] py-0 h-4.5 font-semibold"
                                        >
                                          Partially Awarded ({awardedQty}/{totalQty})
                                        </Badge>
                                      ) : null}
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
                                      {!isFullyAwarded && hasQuoted && !hasPending && (
                                        <Badge
                                          variant="outline"
                                          className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          Ready to Award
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
                                        (new Date().getTime() - parseRfqDateMs(rfq.date)) /
                                          (1000 * 3600 * 24),
                                      ),
                                    );
                                    return (
                                      <TableRow
                                        key={rfq.id}
                                        onClick={() => {
                                          if (rfq.status === "Borrador") {
                                            handleResumeDraft(rfq);
                                          } else {
                                            setSelectedRfq(rfq);
                                          }
                                        }}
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
                                                rfq.status === "Borrador"
                                                  ? "bg-purple-500"
                                                  : rfq.status === "Adjudicado"
                                                  ? "bg-emerald-500"
                                                  : rfq.status === "Cotizado"
                                                  ? "bg-blue-500"
                                                  : "bg-amber-500"
                                              }`}
                                            />
                                            <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                                              {rfq.manufacturer}
                                            </span>
                                            {rfq.variantLabel && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30">
                                                {rfq.variantLabel}
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "cra" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30" title={`Pre-filled from CRA Framework Rates (${rfq.conversionContract || 'CRA'})`}>
                                                CRA Agreement
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "spot" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" title={`Pre-filled SPOT baseline (100% FCA) from ${rfq.prefillSourceProject ?? 'previous tender'}`}>
                                                SPOT Baseline (100% FCA)
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "exact" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" title={`Pre-filled exact match from ${rfq.prefillSourceProject ?? 'previous tender'}`}>
                                                Pre-filled
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "workshop" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30" title={`Pre-filled workshop baseline from ${rfq.prefillSourceProject ?? 'previous tender'}`}>
                                                Pre-filled (WS)
                                              </Badge>
                                            )}
                                            {rfq.drawingSummary && (
                                              <span
                                                className="inline-flex items-center gap-1 text-[9.5px] font-mono text-[#0D3A6B] dark:text-blue-300 bg-[#0D3A6B]/10 px-1.5 py-0 h-4 rounded border border-[#0D3A6B]/20"
                                                title={
                                                  rfq.isSnapshotFrozen
                                                    ? `Frozen Drawing Snapshot: ${rfq.drawingSummary}`
                                                    : `Engineering Drawing: ${rfq.drawingSummary}`
                                                }
                                              >
                                                {rfq.isSnapshotFrozen && <Lock className="h-2.5 w-2.5 shrink-0 opacity-80" />}
                                                {rfq.drawingSummary}
                                              </span>
                                            )}
                                            {rfq.catalogUpdateAlert?.hasAnyUpdate && rfq.catalogUpdateAlert.summaryLabel && (
                                              <Badge
                                                variant="outline"
                                                className="text-[9.5px] py-0 px-1.5 h-4 gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold"
                                                title={[
                                                  "Master catalog updated after this RFQ was sent (RFQ remains immutable):",
                                                  ...rfq.catalogUpdateAlert.tcoDiffs.map(
                                                    (d: TcoSnapshotFieldDiff) => `TCO ${d.label}: ${d.sentValue} → ${d.currentValue}`
                                                  ),
                                                  ...rfq.catalogUpdateAlert.drawingDiffs.map(
                                                    (d: DrawingSnapshotModelDiff) => `Drawing ${d.towerCode}: ${d.sentDrawing} → ${d.currentDrawing}`
                                                  ),
                                                ].join("\n")}
                                              >
                                                <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                                {rfq.catalogUpdateAlert.summaryLabel}
                                              </Badge>
                                            )}
                                          </div>
                                        </TableCell>
                                        <TableCell className="py-1 text-center">
                                          <Badge
                                            variant="outline"
                                            className="font-mono text-[10.5px] py-0 h-4.5 bg-background text-foreground/80 border-border"
                                          >
                                            {rfq.qty} WTG
                                          </Badge>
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
                                          {rfq.status === "Borrador" && (
                                            <span className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold bg-purple-500/15 border border-purple-500/20 px-2 py-0.5 rounded-full">
                                              Draft
                                            </span>
                                          )}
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
                                          {rfq.status === "Borrador" ? (
                                            <div className="flex items-center justify-end gap-1.5">
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                title="Resume Draft"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleResumeDraft(rfq);
                                                }}
                                                className="h-6 px-2 text-[11px] font-medium border-purple-500/40 text-purple-600 dark:text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 gap-1 shadow-2xs"
                                              >
                                                <Play className="h-2.5 w-2.5 fill-current" />
                                                Resume
                                              </Button>
                                              <Button
                                                variant="ghost"
                                                size="icon"
                                                title="Delete Draft"
                                                onClick={async (e) => {
                                                  e.stopPropagation();
                                                  if (
                                                    window.confirm(
                                                      "Are you sure you want to permanently delete this Draft?",
                                                    )
                                                  ) {
                                                    try {
                                                      await deleteConversionRfq({
                                                        data: { rfqId: rfq.id },
                                                      });
                                                      setRfqs(rfqs.filter((r) => r.id !== rfq.id));
                                                    } catch (err) {
                                                      alert("Error deleting Draft.");
                                                    }
                                                  }
                                                }}
                                                className="h-6 w-6 text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                                              >
                                                <Trash2 className="h-3 w-3" />
                                              </Button>
                                            </div>
                                          ) : (
                                            <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                              <Button
                                                variant="ghost"
                                                size="icon"
                                                title={rfq.status === "Pendiente" ? "Edit RFQ Scope" : "Create Revision / Duplicate"}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  if (rfq.status === "Pendiente") {
                                                    handleEditPendingRfq(rfq);
                                                  } else {
                                                    handleDuplicateRfq(rfq);
                                                  }
                                                }}
                                                className="h-6 w-6 text-muted-foreground hover:text-blue-500 hover:bg-blue-500/10"
                                              >
                                                {rfq.status === "Pendiente" ? (
                                                  <Pencil className="h-3 w-3" />
                                                ) : (
                                                  <Copy className="h-3 w-3" />
                                                )}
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
                                          )}
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                              </Fragment>
                            );
                          })
                        ) : (
                          allManufacturerKeys.map((manufacturerName) => {
                            const groupRfqs = manufacturerGroups[manufacturerName];
                            const manuInfo = manufacturers.find(
                              (m) => m.name.toLowerCase() === manufacturerName.toLowerCase(),
                            );
                            const totalTowers = groupRfqs.reduce((sum, r) => sum + (r.qty || 0), 0);
                            const awardedCount = groupRfqs.filter((r) => r.status === "Adjudicado").length;
                            const quotedCount = groupRfqs.filter((r) => r.status === "Cotizado").length;
                            const pendingCount = groupRfqs.filter((r) => r.status === "Pendiente").length;
                            const rejectedCount = groupRfqs.filter((r) => r.status === "Rechazado").length;
                            const isExpanded = !!expandedManufacturers[manufacturerName];

                            return (
                              <Fragment key={manufacturerName}>
                                {/* MASTER MANUFACTURER ROW */}
                                <TableRow
                                  onClick={() =>
                                    setExpandedManufacturers((prev) => ({
                                      ...prev,
                                      [manufacturerName]: !prev[manufacturerName],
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
                                      <div className="p-1 rounded bg-primary/10 text-primary">
                                        <Factory className="h-3.5 w-3.5" />
                                      </div>
                                      <span className="font-bold text-xs text-foreground tracking-tight">
                                        {manufacturerName}
                                      </span>
                                      {manuInfo?.country && (
                                        <span className="text-[10px] text-muted-foreground font-mono bg-background/80 px-1.5 py-0.2 rounded border border-border/60 flex items-center gap-1">
                                          <Globe className="h-2.5 w-2.5" />
                                          {manuInfo.country}
                                        </span>
                                      )}
                                      <span className="text-[10px] font-normal text-muted-foreground bg-background px-1.5 py-0.2 rounded-full border border-border">
                                        {groupRfqs.length} {groupRfqs.length === 1 ? "offer" : "offers"}
                                      </span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="py-1 text-center">
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] py-0 px-2 h-5 font-mono bg-primary/5 text-primary border-primary/20"
                                    >
                                      {totalTowers} Towers
                                    </Badge>
                                  </TableCell>
                                  <TableCell colSpan={3} className="py-1">
                                    <div className="flex items-center justify-center gap-1.5">
                                      {awardedCount > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          {awardedCount} Awarded
                                        </Badge>
                                      )}
                                      {quotedCount > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="bg-blue-500/10 text-blue-400 border-blue-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          {quotedCount} Quoted
                                        </Badge>
                                      )}
                                      {pendingCount > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          {pendingCount} Pending
                                        </Badge>
                                      )}
                                      {rejectedCount > 0 && (
                                        <Badge
                                          variant="outline"
                                          className="bg-rose-500/10 text-rose-500 border-rose-500/20 text-[9.5px] py-0 h-4.5"
                                        >
                                          {rejectedCount} Rejected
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

                                {/* SUB-ROWS FOR MANUFACTURER: Sorted from newest to oldest */}
                                {isExpanded &&
                                  groupRfqs.map((rfq) => {
                                    const days = Math.max(
                                      0,
                                      Math.floor(
                                        (new Date().getTime() - parseRfqDateMs(rfq.date)) /
                                          (1000 * 3600 * 24),
                                      ),
                                    );
                                    const proj = projectsDB.find((p) => p.name === rfq.project);
                                    return (
                                      <TableRow
                                        key={rfq.id}
                                        onClick={() => {
                                          if (rfq.status === "Borrador") {
                                            handleResumeDraft(rfq);
                                          } else {
                                            setSelectedRfq(rfq);
                                          }
                                        }}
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
                                                rfq.status === "Borrador"
                                                  ? "bg-purple-500"
                                                  : rfq.status === "Adjudicado"
                                                  ? "bg-emerald-500"
                                                  : rfq.status === "Cotizado"
                                                  ? "bg-blue-500"
                                                  : "bg-amber-500"
                                              }`}
                                            />
                                            <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                                              {rfq.project}
                                            </span>
                                            {rfq.variantLabel && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30">
                                                {rfq.variantLabel}
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "cra" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30" title={`Pre-filled from CRA Framework Rates (${rfq.conversionContract || 'CRA'})`}>
                                                CRA Agreement
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "spot" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" title={`Pre-filled SPOT baseline (100% FCA) from ${rfq.prefillSourceProject ?? 'previous tender'}`}>
                                                SPOT Baseline (100% FCA)
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "exact" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30" title={`Pre-filled exact match from ${rfq.prefillSourceProject ?? 'previous tender'}`}>
                                                Pre-filled
                                              </Badge>
                                            )}
                                            {rfq.prefillMatchTier === "workshop" && (
                                              <Badge variant="outline" className="text-[9.5px] py-0 px-1.5 h-4 font-mono font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30" title={`Pre-filled workshop baseline from ${rfq.prefillSourceProject ?? 'previous tender'}`}>
                                                Pre-filled (WS)
                                              </Badge>
                                            )}
                                            {(rfq.model || proj?.model) && (
                                              <span className="text-[10px] text-muted-foreground font-mono bg-background/80 px-1.5 py-0.2 rounded border border-border/60">
                                                {rfq.model || proj?.model}
                                              </span>
                                            )}
                                            {rfq.drawingSummary && (
                                              <span
                                                className="inline-flex items-center gap-1 text-[9.5px] font-mono text-[#0D3A6B] dark:text-blue-300 bg-[#0D3A6B]/10 px-1.5 py-0 h-4 rounded border border-[#0D3A6B]/20"
                                                title={
                                                  rfq.isSnapshotFrozen
                                                    ? `Frozen Drawing Snapshot: ${rfq.drawingSummary}`
                                                    : `Engineering Drawing: ${rfq.drawingSummary}`
                                                }
                                              >
                                                {rfq.isSnapshotFrozen && <Lock className="h-2.5 w-2.5 shrink-0 opacity-80" />}
                                                {rfq.drawingSummary}
                                              </span>
                                            )}
                                            {rfq.catalogUpdateAlert?.hasAnyUpdate && rfq.catalogUpdateAlert.summaryLabel && (
                                              <Badge
                                                variant="outline"
                                                className="text-[9.5px] py-0 px-1.5 h-4 gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold"
                                                title={[
                                                  "Master catalog updated after this RFQ was sent (RFQ remains immutable):",
                                                  ...rfq.catalogUpdateAlert.tcoDiffs.map(
                                                    (d: TcoSnapshotFieldDiff) => `TCO ${d.label}: ${d.sentValue} → ${d.currentValue}`
                                                  ),
                                                  ...rfq.catalogUpdateAlert.drawingDiffs.map(
                                                    (d: DrawingSnapshotModelDiff) => `Drawing ${d.towerCode}: ${d.sentDrawing} → ${d.currentDrawing}`
                                                  ),
                                                ].join("\n")}
                                              >
                                                <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                                {rfq.catalogUpdateAlert.summaryLabel}
                                              </Badge>
                                            )}
                                          </div>
                                        </TableCell>
                                        <TableCell className="py-1 text-center">
                                          <Badge
                                            variant="outline"
                                            className="font-mono text-[10.5px] py-0 h-4.5 bg-background text-foreground/80 border-border"
                                          >
                                            {rfq.qty} WTG
                                          </Badge>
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
                                          {rfq.status === "Borrador" && (
                                            <span className="text-[10px] text-purple-700 dark:text-purple-300 font-semibold bg-purple-500/15 border border-purple-500/20 px-2 py-0.5 rounded-full">
                                              Draft
                                            </span>
                                          )}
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
                                          {rfq.status === "Borrador" ? (
                                            <div className="flex items-center justify-end gap-1.5">
                                              <Button
                                                variant="outline"
                                                size="sm"
                                                title="Resume Draft"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleResumeDraft(rfq);
                                                }}
                                                className="h-6 px-2 text-[11px] font-medium border-purple-500/40 text-purple-600 dark:text-purple-300 bg-purple-500/10 hover:bg-purple-500/20 gap-1 shadow-2xs"
                                              >
                                                <Play className="h-2.5 w-2.5 fill-current" />
                                                Resume
                                              </Button>
                                              <Button
                                                variant="ghost"
                                                size="icon"
                                                title="Delete Draft"
                                                onClick={async (e) => {
                                                  e.stopPropagation();
                                                  if (
                                                    window.confirm(
                                                      "Are you sure you want to permanently delete this Draft?",
                                                    )
                                                  ) {
                                                    try {
                                                      await deleteConversionRfq({
                                                        data: { rfqId: rfq.id },
                                                      });
                                                      setRfqs(rfqs.filter((r) => r.id !== rfq.id));
                                                    } catch (err) {
                                                      alert("Error deleting Draft.");
                                                    }
                                                  }
                                                }}
                                                className="h-6 w-6 text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10"
                                              >
                                                <Trash2 className="h-3 w-3" />
                                              </Button>
                                            </div>
                                          ) : (
                                            <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                              <Button
                                                variant="ghost"
                                                size="icon"
                                                title={rfq.status === "Pendiente" ? "Edit RFQ Scope" : "Create Revision / Duplicate"}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  if (rfq.status === "Pendiente") {
                                                    handleEditPendingRfq(rfq);
                                                  } else {
                                                    handleDuplicateRfq(rfq);
                                                  }
                                                }}
                                                className="h-6 w-6 text-muted-foreground hover:text-blue-500 hover:bg-blue-500/10"
                                              >
                                                {rfq.status === "Pendiente" ? (
                                                  <Pencil className="h-3 w-3" />
                                                ) : (
                                                  <Copy className="h-3 w-3" />
                                                )}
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
                                          )}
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
                      <strong className="text-foreground">
                        {isProjectMode ? allProjectKeys.length : allManufacturerKeys.length}
                      </strong>{" "}
                      {isProjectMode ? "projects" : "tower manufacturers"}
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
                      {draftRfqsCount > 0 && (
                        <>
                          <span className="opacity-40">•</span>
                          <span>
                            Drafts: <strong className="text-purple-500">{draftRfqsCount}</strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </Card>
                )}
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
                Register Limitations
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
          <SheetContent className="sm:max-w-[820px] w-[92vw] flex flex-col p-0 bg-background border-border text-foreground overflow-hidden">
            {/* Fixed Top Header + Compact Executive Summary */}
            <div className="p-6 pb-4 border-b border-border bg-muted/10 shrink-0 space-y-4">
              <SheetHeader className="space-y-1">
                <div className="flex items-center justify-between pr-6">
                  <SheetTitle className="text-foreground text-lg flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    {t("conversion.detail.title")}
                    <span className="text-xs font-mono font-semibold text-muted-foreground bg-muted px-2 py-0.5 rounded border border-border/60">
                      {selectedRfq.id}
                    </span>
                  </SheetTitle>
                  <div>
                    {selectedRfq.status === "Cotizado" && (
                      <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">Quoted</Badge>
                    )}
                    {selectedRfq.status === "Pendiente" && (
                      <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30">Pending</Badge>
                    )}
                    {selectedRfq.status === "En Revisión" && (
                      <Badge className="bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30">Under Review</Badge>
                    )}
                    {selectedRfq.status === "En Re-negociación" && (
                      <Badge className="bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30">Under Negotiation</Badge>
                    )}
                    {selectedRfq.status === "Rechazado" && (
                      <Badge className="bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30">Rejected</Badge>
                    )}
                    {selectedRfq.status === "Adjudicado" && (
                      <Badge className="bg-emerald-600 text-white">Awarded</Badge>
                    )}
                    {selectedRfq.proposedSchedule && (
                      <Badge
                        variant="outline"
                        className={
                          hasScheduleDeviation(selectedRfq.proposedSchedule)
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[10px] font-mono"
                            : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 text-[10px] font-mono"
                        }
                      >
                        {hasScheduleDeviation(selectedRfq.proposedSchedule)
                          ? `Schedule ${selectedRfq.proposedSchedule.deltaWeeks > 0 ? `+${selectedRfq.proposedSchedule.deltaWeeks}w` : `${selectedRfq.proposedSchedule.deltaWeeks}w`}`
                          : "Schedule OK"}
                      </Badge>
                    )}
                  </div>
                </div>
                <SheetDescription className="text-xs text-muted-foreground">
                  {t("conversion.detail.sub")}
                </SheetDescription>
              </SheetHeader>

              {/* Compact 3-Column Executive Info Box */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-2.5 p-3.5 rounded-xl bg-muted/40 border border-border/50 text-xs">
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t("conversion.col.project")}
                  </span>
                  <div className="font-semibold text-foreground truncate">{selectedRfq.project}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t("conversion.col.manufacturer")}
                  </span>
                  <div className="font-semibold text-foreground truncate">{selectedRfq.manufacturer}</div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    {t("conversion.detail.sent")} &amp; Volume
                  </span>
                  <div className="font-semibold text-foreground">
                    {selectedRfq.date} <span className="text-muted-foreground font-normal">· {selectedRfq.qty || 0} WTG</span>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    Net / Gross Weight
                  </span>
                  <div className="font-semibold font-mono text-foreground flex items-center gap-1.5">
                    <span>{selectedRfq.steel ? `${selectedRfq.steel.toLocaleString()} t` : "-"}</span>
                    <span className="text-muted-foreground">/</span>
                    <span className="text-primary">
                      {selectedRfq.grossSteel
                        ? `${selectedRfq.grossSteel.toLocaleString()} t`
                        : selectedRfq.steel
                        ? `${Math.round(selectedRfq.steel * 1.03).toLocaleString()} t`
                        : "-"}
                    </span>
                    <span className="text-[9px] text-primary bg-primary/10 px-1 py-0.2 rounded">
                      +{selectedRfq.scrapRate ?? 3.0}%
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    Conversion Contract
                  </span>
                  <div className="font-semibold font-mono mt-0.5">
                    <Badge variant="outline" className={`text-[10px] font-mono h-5 ${
                      selectedRfq.conversionContract && selectedRfq.conversionContract !== "SPOT"
                        ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30 font-bold"
                        : "bg-muted text-muted-foreground border-border"
                    }`}>
                      {selectedRfq.conversionContract || "SPOT"}
                    </Badge>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider block">
                    Delivery Scope (Incoterm)
                  </span>
                  <div className="font-semibold font-mono mt-0.5">
                    <Badge variant="outline" className="text-[10px] font-mono h-5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-bold">
                      {selectedRfq.offeredIncoterm || "FCA"} — Plant Gate
                    </Badge>
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-2 border-t border-border/40 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="h-3 w-3 text-[#0D3A6B] dark:text-blue-400" />
                    Engineering Drawing &amp; TCO Baseline
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-xs text-[#0D3A6B] dark:text-blue-300">
                      {selectedRfq.drawingSummary || "Not linked"}
                    </span>
                    {selectedRfq.tcoData?.specs?.tcoRevision && (
                      <Badge variant="outline" className="text-[10px] font-mono h-5 bg-background text-foreground border-border">
                        TCO {selectedRfq.tcoData.specs.tcoRevision}
                      </Badge>
                    )}
                    {selectedRfq.isSnapshotFrozen && (
                      <Badge
                        variant="outline"
                        className="text-[10px] font-mono h-5 gap-1 bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30"
                        title="TCO and Engineering Drawing are frozen on this dispatched RFQ. Create a new RFQ to quote against newer revisions."
                      >
                        <Lock className="h-2.5 w-2.5" />
                        Immutable Snapshot
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-3 pt-2 border-t border-border/40 flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
                    Supplier Offer Validity
                  </span>
                  {(() => {
                    const valEval = evaluateQuoteValidity({
                      quoteValidityDays: selectedRfq.quoteValidityDays,
                      quoteValidUntil: selectedRfq.quoteValidUntil,
                      submittedAt: selectedRfq.submittedAt,
                    });
                    if (!valEval.hasValidity) {
                      return (
                        <span className="text-[11px] text-muted-foreground italic">
                          Not specified by supplier
                        </span>
                      );
                    }
                    const badgeCls =
                      valEval.state === "expired"
                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                        : valEval.state === "expiring_soon"
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30"
                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
                    const remainingText =
                      valEval.daysRemaining === null
                        ? ""
                        : valEval.daysRemaining < 0
                          ? `Expired (${Math.abs(valEval.daysRemaining)}d ago)`
                          : valEval.daysRemaining === 0
                            ? "Expires today"
                            : `${valEval.daysRemaining}d left`;
                    return (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-semibold text-foreground text-xs">
                          {valEval.days ? `${valEval.days} days` : "Valid"}
                          {valEval.validUntil ? ` · Valid until ${formatIsoDateDmy(valEval.validUntil)}` : ""}
                        </span>
                        {remainingText && (
                          <Badge variant="outline" className={`text-[10px] font-mono h-5 font-bold ${badgeCls}`}>
                            {remainingText}
                          </Badge>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Alert Banner when Master TCO or Engineering Drawing was updated after dispatch */}
              {selectedRfq.catalogUpdateAlert?.hasAnyUpdate && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs space-y-2.5">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2 flex-wrap">
                          <span>Master Catalog Updated Since Dispatch</span>
                          {selectedRfq.catalogUpdateAlert.summaryLabel && (
                            <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4.5 bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/40 font-semibold">
                              {selectedRfq.catalogUpdateAlert.summaryLabel}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                          This RFQ stays strictly locked to the TCO &amp; Drawing sent to{" "}
                          <strong>{selectedRfq.manufacturer}</strong>. To request a quote under the updated
                          specification, generate a new RFQ.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const targetProject = selectedRfq.project;
                        setSelectedRfq(null);
                        handleOpenNewRfq(targetProject);
                      }}
                      className="h-7 px-2.5 text-[11px] bg-background border-amber-500/50 text-amber-900 dark:text-amber-200 hover:bg-amber-500/15 shrink-0 font-semibold"
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      Create New Updated RFQ
                    </Button>
                  </div>

                  <div className="rounded-lg border border-amber-500/25 bg-background/80 overflow-hidden">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="bg-amber-500/10 text-amber-950 dark:text-amber-200 border-b border-amber-500/20">
                          <th className="text-left py-1.5 px-2.5 font-semibold">Parameter / Model</th>
                          <th className="text-left py-1.5 px-2.5 font-semibold">Sent in RFQ (Frozen)</th>
                          <th className="text-left py-1.5 px-2.5 font-semibold">Current Master Catalog</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {selectedRfq.catalogUpdateAlert.drawingDiffs.map((diff, idx) => (
                          <tr key={`drw-diff-${idx}`}>
                            <td className="py-1.5 px-2.5 font-medium text-foreground">
                              Drawing ({diff.towerCode})
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-muted-foreground">
                              {diff.sentDrawing}
                              {diff.sentStatus ? ` · ${diff.sentStatus}` : ""}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono font-semibold text-amber-800 dark:text-amber-300">
                              {diff.currentDrawing}
                              {diff.currentStatus ? ` · ${diff.currentStatus}` : ""}
                            </td>
                          </tr>
                        ))}
                        {selectedRfq.catalogUpdateAlert.tcoDiffs.map((diff, idx) => (
                          <tr key={`tco-diff-${idx}`}>
                            <td className="py-1.5 px-2.5 font-medium text-foreground">
                              TCO · {diff.label}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-muted-foreground">
                              {diff.sentValue}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono font-semibold text-amber-800 dark:text-amber-300">
                              {diff.currentValue}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Status Alert for Rejections */}
              {selectedRfq.status === "Rechazado" && (
                <div className="p-3 rounded-xl bg-red-950/20 border border-red-500/20 flex gap-2.5 text-xs">
                  <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-red-300">Rejection Reason: </span>
                    <span className="text-red-200/80">
                      {selectedRfq.rejectionReason
                        ? t(`conversion.reason.${selectedRfq.rejectionReason}` as any)
                        : "Not specified"}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Tabbed Content Area (Eliminates long vertical scroll) */}
            <Tabs
              value={selectedRfqDetailTab}
              onValueChange={setSelectedRfqDetailTab}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="px-6 pt-2.5 border-b border-border/60 bg-background shrink-0">
                <TabsList className="h-9 bg-muted/60 p-1 gap-1">
                  <TabsTrigger value="overview" className="text-xs h-7 px-3.5">
                    Overview &amp; Timeline
                  </TabsTrigger>
                  <TabsTrigger value="direct-buy" className="text-xs h-7 px-3.5">
                    Direct Buy &amp; Supply Chain
                  </TabsTrigger>
                  <TabsTrigger value="conversion" className="text-xs h-7 px-3.5">
                    Conversion Breakdown
                  </TabsTrigger>
                  <TabsTrigger value="versions" className="text-xs h-7 px-3.5 gap-1.5">
                    <History className="h-3.5 w-3.5" />
                    <span>Quotation Versions</span>
                    {selectedRfqVersions.length > 0 && (
                      <Badge
                        variant="outline"
                        className="text-[9px] h-4 px-1 font-mono bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30"
                      >
                        {selectedRfqVersions.length}
                      </Badge>
                    )}
                  </TabsTrigger>
                </TabsList>
              </div>

              {/* TAB 1: OVERVIEW & TIMELINE */}
              <TabsContent value="overview" className="flex-1 overflow-y-auto p-6 m-0 space-y-5">
                {selectedRfqDeviations.length > 0 && (
                  <div className="space-y-2.5">
                    {selectedRfqDeviations.map((dev) => (
                      <CostDeviationWorkflowCard
                        key={dev.id}
                        deviation={dev}
                        isVpUser={
                          Boolean(currentUser?.isVp) ||
                          currentUser?.roleId === "director" ||
                          currentUser?.id === "roberto-de-castro-director"
                        }
                        currentUserRoleId={currentUser?.roleId}
                        currentUserName={currentUser?.name || "Nordex User"}
                        currentUserId={currentUser?.id}
                        isAdmin={Boolean(currentUser?.isAdmin)}
                        onUpdated={(updated) => {
                          setSelectedRfqDeviations((prev) =>
                            prev.map((d) => (d.id === updated.id ? updated : d))
                          );
                          void refreshNotifications();
                          getRfqAuditLogs({ data: { rfqId: selectedRfq.id } }).then(setAuditLogs);
                        }}
                      />
                    ))}
                  </div>
                )}
                {selectedRfq.proposedSchedule && (
                  <RfqScheduleComparison
                    proposal={selectedRfq.proposedSchedule}
                    manufacturerName={selectedRfq.manufacturer}
                  />
                )}
                {selectedRfq.prefillMatchTier && (
                  <div className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                    selectedRfq.prefillMatchTier === "cra"
                      ? "bg-purple-500/10 border-purple-500/30 text-purple-900 dark:text-purple-200"
                      : selectedRfq.prefillMatchTier === "spot" || selectedRfq.prefillMatchTier === "exact"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200"
                      : "bg-blue-500/10 border-blue-500/30 text-blue-900 dark:text-blue-200"
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <div className={`w-2 h-2 rounded-full shrink-0 ${
                        selectedRfq.prefillMatchTier === "cra"
                          ? "bg-purple-500"
                          : selectedRfq.prefillMatchTier === "spot" || selectedRfq.prefillMatchTier === "exact"
                          ? "bg-emerald-500"
                          : "bg-blue-500"
                      }`} />
                      <div>
                        <span className="font-bold text-foreground block">
                          {selectedRfq.prefillMatchTier === "cra"
                            ? `CRA Framework Agreement Rates (${selectedRfq.conversionContract || 'Contractual Reference'})`
                            : selectedRfq.prefillMatchTier === "spot"
                            ? "SPOT Historical Baseline (100% FCA Workshop Gate)"
                            : selectedRfq.prefillMatchTier === "exact"
                            ? "Pre-filled from Previous Quotation (Exact Match)"
                            : "Pre-filled Workshop Baseline (Transport Open)"}
                        </span>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {selectedRfq.prefillMatchTier === "cra"
                            ? `Rates pre-filled under commercial agreement ${selectedRfq.conversionContract}. Tower fabrication is strictly FCA.`
                            : `Historical baseline sourced organically from project "${selectedRfq.prefillSourceProject ?? 'previous tender'}" (${selectedRfq.prefillSourceDate ?? 'historical tender'}). Strictly FCA.`}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline" className="text-[10px] font-mono shrink-0">
                      {selectedRfq.prefillMatchTier === "cra" ? "CRA Framework" : "100% FCA Baseline"}
                    </Badge>
                  </div>
                )}

                {/* Quick Financial Summary */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                      Conversion / WTG
                    </span>
                    <span className="text-base font-bold font-mono text-foreground mt-0.5 block">
                      {(() => {
                        const sum = (selectedRfq.conversionItems || []).reduce((acc, c) => acc + (Number(c.cost) || 0), 0);
                        return sum > 0 ? `€ ${sum.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "Pending";
                      })()}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-border bg-muted/20">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground block">
                      Flanges Currency
                    </span>
                    <span className="text-base font-bold font-mono text-foreground mt-0.5 block">
                      {selectedRfq.flangeCurrency || "EUR"}
                      {selectedRfq.flangeCurrency && selectedRfq.flangeCurrency !== "EUR" && (
                        <span className="text-[10px] text-primary ml-1.5 font-normal">
                          (FX: {selectedRfq.flangeExchangeRate || 1.0})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl border border-border bg-primary/5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-primary block">
                      Tower Total Landed
                    </span>
                    <span className="text-base font-bold font-mono text-primary mt-0.5 block">
                      {selectedRfq.totalLandedCost
                        ? `€ ${Number(selectedRfq.totalLandedCost).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                        : "Pending"}
                    </span>
                  </div>
                </div>

                {/* Compact Activity Timeline */}
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-primary" />
                    Activity Timeline
                  </h3>
                  <div className="relative pl-6 space-y-3 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-border">
                    {auditLogs.map((log: any) => (
                      <div key={log.id} className="relative">
                        <div className="absolute -left-[19px] top-1.5 w-3 h-3 rounded-full border-2 border-primary bg-background" />
                        <div className="p-3 rounded-lg border border-border bg-muted/20 text-xs">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-bold text-foreground">{log.action}</span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {new Date(log.timestamp).toLocaleString()}
                            </span>
                          </div>
                          {log.newValue && (
                            <div className="text-foreground/85 mb-1">{log.newValue}</div>
                          )}
                          <div className="text-[11px] text-muted-foreground italic">
                            &ldquo;{log.justification}&rdquo; — {log.userName}
                          </div>
                        </div>
                      </div>
                    ))}
                    {auditLogs.length === 0 && (
                      <div className="text-xs text-muted-foreground py-4 pl-2">
                        No activity logged for this RFQ yet.
                      </div>
                    )}
                  </div>
                </div>
              </TabsContent>

              {/* TAB 2: DIRECT BUY & SUPPLY CHAIN */}
              <TabsContent value="direct-buy" className="flex-1 overflow-y-auto p-6 m-0 space-y-6">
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
                            ? { supplier: selectedRfq.steelProvider || "ArcelorMittal", contract: resolveContractDisplayName("steel", selectedRfq.steelContract, "CTR-2024-899-AM") }
                            : category === "flanges"
                            ? { supplier: selectedRfq.flangesProvider || "Iraeta Energy Equipment Co., Ltd", contract: resolveContractDisplayName("flanges", selectedRfq.flangesContract, "Flanges Contract") }
                            : category === "doorframes"
                            ? { supplier: selectedRfq.doorFramesProvider || "Mock Door Frames Supplier", contract: resolveContractDisplayName("doorframes", selectedRfq.doorFramesContract, "Door Frames Contract") }
                            : category === "internals"
                            ? { supplier: selectedRfq.internalsProvider || "Lynxeo", contract: resolveContractDisplayName("internals", selectedRfq.internalsContract, "LYNXEO-2027-01") }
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
                                      {normalizeRfqInternalsList(selectedRfq.internalsContracts, (cid) =>
                                        resolveContractDisplayName("internals", cid, "SPOT")
                                      ).map((row) => (
                                        <span
                                          key={row.key}
                                          className="text-muted-foreground bg-background/60 px-1.5 py-0.5 rounded border border-border/50"
                                        >
                                          <span className="text-primary font-semibold mr-1">{row.component}:</span>
                                          <strong className="text-foreground mr-1">{row.supplierName}</strong>
                                          {row.hasPrice && (
                                            <span className="font-mono text-primary font-semibold">
                                              (€{row.unitCostEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                                            </span>
                                          )}
                                          {row.hasPriceDeviation && (
                                            <span className="ml-1 font-mono text-[10px] font-bold text-amber-700 dark:text-amber-400">
                                              [{row.priceDeviationEur > 0 ? "+" : ""}€{row.priceDeviationEur.toFixed(2)}]
                                            </span>
                                          )}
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
                                      <span title="Live Contract Price">
                                        <Activity className="inline-block w-3 h-3 text-emerald-400 mr-1" />
                                      </span>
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
                        <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50 break-all">
                          {resolveContractDisplayName("steel", selectedRfq.steelContract, "CTR-2024-899-AM")}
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
                        <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50 break-all">
                          {resolveContractDisplayName("flanges", selectedRfq.flangesContract, "Flanges Contract")}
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
                        <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50 break-all">
                          {resolveContractDisplayName("doorframes", selectedRfq.doorFramesContract, "Door Frames Contract")}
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
                      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                        {normalizeRfqInternalsList(selectedRfq.internalsContracts, (cid) =>
                          resolveContractDisplayName("internals", cid, "SPOT")
                        ).map((row) => (
                          <div
                            key={row.key}
                            className={`p-2 rounded border text-xs space-y-1 ${
                              row.hasPriceDeviation
                                ? "bg-amber-500/[0.06] border-amber-500/40"
                                : "bg-background/80 border-border/60"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-primary truncate" title={row.component}>
                                {row.component}
                              </span>
                              <span className="font-mono text-[11px] text-foreground font-semibold shrink-0">
                                {row.hasPrice
                                  ? `€${row.unitCostEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                  : "—"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-muted-foreground truncate" title={row.supplierName}>
                                {row.supplierName}
                              </span>
                              {row.incoterm !== "—" && (
                                <span className="text-[10px] font-mono uppercase px-1.5 py-0.2 rounded bg-primary/10 text-primary shrink-0">
                                  {row.incoterm}
                                </span>
                              )}
                            </div>
                            {row.hasPriceDeviation && row.towerManufacturerPriceEur !== null && (
                              <div className="pt-1 border-t border-amber-500/25 space-y-0.5 text-[10.5px]">
                                <div className="flex items-center justify-between gap-2 font-mono">
                                  <span className="text-muted-foreground">
                                    Nordex: €{row.nordexPriceEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} → TM: €{row.towerManufacturerPriceEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      row.priceDeviationEur > 0
                                        ? "text-amber-700 dark:text-amber-400"
                                        : "text-emerald-700 dark:text-emerald-400"
                                    }`}
                                  >
                                    {row.priceDeviationEur > 0 ? "+" : ""}€{row.priceDeviationEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                </div>
                                {row.deviationReason && (
                                  <p className="text-foreground/85 italic">
                                    “{row.deviationReason}”
                                  </p>
                                )}
                              </div>
                            )}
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
                          <div className="font-mono text-primary font-semibold bg-background/60 px-2.5 py-1.5 rounded border border-border/50 break-all">
                            {resolveContractDisplayName("internals", selectedRfq.internalsContract, "LYNXEO-2027-01")}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              </TabsContent>

              {/* TAB 3: CONVERSION BREAKDOWN */}
              <TabsContent value="conversion" className="flex-1 overflow-y-auto p-6 m-0 space-y-4">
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

                {/* Additional / Optional Costs submitted by Tower Manufacturer */}
                {Array.isArray(selectedRfq.additionalCosts) && selectedRfq.additionalCosts.length > 0 && (() => {
                  const wtgQty = Math.max(1, Number(selectedRfq.qty) || 1);
                  const addSum = summarizeAdditionalCosts(selectedRfq.additionalCosts, wtgQty);
                  return (
                    <div className="space-y-2 pt-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                          Additional / Optional Costs ({selectedRfq.additionalCosts.length})
                        </h4>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          Separate optional scope · {wtgQty} WTG
                        </span>
                      </div>
                      <div className="rounded-lg border border-border overflow-hidden">
                        <Table>
                          <TableHeader className="bg-muted/50">
                            <TableRow className="hover:bg-transparent">
                              <TableHead className="text-xs font-semibold text-muted-foreground w-10 text-center">
                                #
                              </TableHead>
                              <TableHead className="text-xs font-semibold text-muted-foreground">
                                Description &amp; Notes
                              </TableHead>
                              <TableHead className="text-xs font-semibold text-muted-foreground text-right w-40">
                                Cost / Tower (€)
                              </TableHead>
                              <TableHead className="text-xs font-semibold text-muted-foreground text-right w-44">
                                Total Project (€)
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {selectedRfq.additionalCosts.map((item, idx) => {
                              const perTower = Number(item.costPerTower) || 0;
                              const perProj = perTower * wtgQty;
                              return (
                                <TableRow key={item.id || idx} className="hover:bg-transparent border-b border-border/50">
                                  <TableCell className="text-center font-mono text-xs font-bold text-muted-foreground">
                                    {item.itemNumber || idx + 1}
                                  </TableCell>
                                  <TableCell className="text-xs">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-medium text-foreground">{item.description || "—"}</span>
                                      <Badge
                                        variant="outline"
                                        className={`text-[9.5px] py-0 px-1.5 h-4 font-mono ${
                                          item.category === "logistics"
                                            ? "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30 font-semibold"
                                            : "text-muted-foreground"
                                        }`}
                                      >
                                        {item.category === "logistics" ? "Logistics" : "Optional"}
                                      </Badge>
                                    </div>
                                    {item.notes && (
                                      <div className="text-[10.5px] italic text-muted-foreground mt-0.5">
                                        {item.notes}
                                      </div>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs font-semibold">
                                    € {perTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </TableCell>
                                  <TableCell className="text-right font-mono text-xs font-bold text-foreground">
                                    € {perProj.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                            {addSum.logisticsCount > 0 && (
                              <TableRow className="bg-[#0D3A6B]/5 font-semibold border-t border-border">
                                <TableCell colSpan={2} className="text-xs text-[#0D3A6B] dark:text-blue-300 uppercase tracking-wider">
                                  Additional Logistics (Classified under Logistics · Included in Landed Cost)
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-[#0D3A6B] dark:text-blue-300">
                                  € {addSum.logisticsPerTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / WTG
                                </TableCell>
                                <TableCell className="text-right font-mono text-xs text-[#0D3A6B] dark:text-blue-300">
                                  € {addSum.logisticsPerProject.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </TableCell>
                              </TableRow>
                            )}
                            <TableRow className="bg-muted/60 font-bold border-t border-border">
                              <TableCell colSpan={2} className="text-xs text-foreground uppercase tracking-wider">
                                Total Additional / Optional Costs
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-primary">
                                € {addSum.totalPerTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / WTG
                              </TableCell>
                              <TableCell className="text-right font-mono text-xs text-primary">
                                € {addSum.totalPerProject.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  );
                })()}
              </div>
              </TabsContent>

              {/* TAB 4: RETAINED QUOTATION VERSIONS */}
              <TabsContent value="versions" className="flex-1 overflow-y-auto p-6 m-0 space-y-4">
                <RfqQuotationVersionsInspector
                  versions={selectedRfqVersions}
                  loading={isLoadingRfqVersions}
                  selectedVersionNumber={selectedVersionNumber}
                  onSelectVersionNumber={setSelectedVersionNumber}
                />
              </TabsContent>
            </Tabs>

            <SheetFooter className="px-6 py-4 border-t border-border bg-muted/10 shrink-0 flex flex-wrap gap-2 justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {selectedRfq.status === "Pendiente" && (
                  <>
                    <Button
                      onClick={() => {
                        const matchedMfr = manufacturers.find(
                          (m) => m.name.toLowerCase() === (selectedRfq.manufacturer || "").toLowerCase()
                        );
                        const rfqContacts = (matchedMfr?.contacts || []).filter(
                          (c: any) => c.receivesRfq !== false && c.email
                        );
                        if (rfqContacts.length > 0 && !emailSupplier) {
                          setEmailSupplier(rfqContacts.map((c: any) => c.email).join(", "));
                        }
                        setIsSendingEmail(true);
                      }}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-9 px-4 rounded-lg flex items-center gap-2"
                    >
                      <Mail className="h-4 w-4" />
                      Dispatch RFQ &amp; Logistics Links
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setExtendDaysInput(String(selectedRfq.extensionRequestedDays || 7));
                        setExtendNoteInput("");
                        setIsExtendModalOpen(true);
                      }}
                      className={`text-xs h-9 px-3.5 rounded-lg flex items-center gap-1.5 font-semibold ${
                        selectedRfq.extensionRequestStatus === "pending"
                          ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25"
                          : "border-border text-foreground hover:bg-muted/50"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {selectedRfq.extensionRequestStatus === "pending"
                        ? `Approve / Extend Validity (+${selectedRfq.extensionRequestedDays || 7}d requested)`
                        : "Extend Validity (GSM)"}
                    </Button>
                  </>
                )}
                {selectedRfq.tokenExpiresAt && (
                  <span className="text-[11px] font-mono text-muted-foreground px-2 py-1 rounded bg-muted/50 border border-border">
                    Expires: {selectedRfq.tokenExpiresAt.slice(0, 10)}
                  </span>
                )}
                {selectedRfq.status !== "Borrador" && selectedRfq.status !== "Pendiente" && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsRequestDeviationModalOpen(true)}
                    className="border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20 text-xs h-9 px-3.5 rounded-lg flex items-center gap-1.5 font-semibold"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {selectedRfq.status === "Adjudicado"
                      ? "Request Post-Award Deviation"
                      : "Scoped Cost Deviation"}
                  </Button>
                )}
                {selectedRfqVersions.length > 0 &&
                  selectedRfq.status !== "Adjudicado" &&
                  selectedRfq.status !== "Borrador" && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setRevisionDaysInput("7");
                        setRevisionReasonInput("");
                        setIsRequestRevisionModalOpen(true);
                      }}
                      className="border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10 text-xs h-9 px-3.5 rounded-lg flex items-center gap-1.5 font-semibold"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Request Revised Quote (v{selectedRfqVersions.length + 1})
                    </Button>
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
                        <TableHead className="text-xs text-right w-36">Cost/Tower (€)</TableHead>
                        <TableHead className="text-xs text-right w-36">Project Total (€)</TableHead>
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
              Cancel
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
      <Dialog 
        open={isSendingEmail} 
        onOpenChange={(open) => {
          setIsSendingEmail(open);
          if (!open) {
            setDispatchResult(null);
            setEmailSupplier("");
          }
        }}
      >
        <DialogContent className={dispatchResult ? "sm:max-w-xl bg-background border-border text-foreground z-[200]" : "sm:max-w-md bg-background border-border text-foreground z-[200]"}>
          {dispatchResult ? (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div>
                    <DialogTitle className="text-base font-bold text-foreground">
                      RFQ & Logistics Notifications Dispatched
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                      Secure links have been generated and corresponding notification emails dispatched.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 py-3 text-xs">
                {/* 1. Supplier / Manufacturer */}
                <div className="p-3 bg-muted/40 rounded-lg border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-foreground">
                      <Mail className="w-4 h-4 text-primary" />
                      <span>1. Link for Manufacturer: {selectedRfq?.manufacturer}</span>
                    </div>
                    <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20">
                      Valid for {emailDeadline} days
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Sent to: <strong className="text-foreground">{emailSupplier}</strong>
                  </p>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={dispatchResult.magicLink || ""}
                      className="text-[11px] font-mono h-8 bg-background select-all"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 shrink-0 gap-1"
                      onClick={() => {
                        if (dispatchResult.magicLink) {
                          navigator.clipboard.writeText(dispatchResult.magicLink);
                          setCopiedLink("magic");
                          setTimeout(() => setCopiedLink(null), 2000);
                        }
                      }}
                    >
                      {copiedLink === "magic" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-500 text-[11px]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span className="text-[11px]">Copy</span>
                        </>
                      )}
                    </Button>
                  </div>
                  {dispatchResult.previewUrl && (
                    <div className="pt-1">
                      <a
                        href={dispatchResult.previewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Preview email sent to supplier
                      </a>
                    </div>
                  )}
                </div>

                {/* 2. Logistics */}
                {dispatchResult.logisticsSkipped ? (
                  <div className="p-3 bg-muted/30 rounded-lg border border-border space-y-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-foreground">
                        <Truck className="w-4 h-4 text-muted-foreground" />
                        <span>2. Logistics Team (TOWER LOG)</span>
                      </div>
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Skipped (TM Only)
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      This RFQ was configured as <strong>Tower Manufacturer Only</strong>. No email was sent to the Logistics team.
                    </p>
                  </div>
                ) : (
                <div className="p-3 bg-primary/5 rounded-lg border border-primary/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-bold text-foreground">
                      <Truck className="w-4 h-4 text-primary" />
                      <span>2. Link sent to Logistics Department</span>
                    </div>
                    <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/30 font-medium">
                      Notified
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Sent to: <strong className="text-foreground">{dispatchResult.logisticsTargetEmail || "Logistics Team (5 recipients)"}</strong> for project <strong className="text-foreground">{dispatchResult.projectName || selectedRfq?.project}</strong>
                  </p>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={dispatchResult.logisticsUrl || ""}
                      className="text-[11px] font-mono h-8 bg-background select-all"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 shrink-0 gap-1"
                      onClick={() => {
                        if (dispatchResult.logisticsUrl) {
                          navigator.clipboard.writeText(dispatchResult.logisticsUrl);
                          setCopiedLink("logistics");
                          setTimeout(() => setCopiedLink(null), 2000);
                        }
                      }}
                    >
                      {copiedLink === "logistics" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-500 text-[11px]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span className="text-[11px]">Copy</span>
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    {dispatchResult.logisticsUrl && (
                      <a
                        href={dispatchResult.logisticsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-2xs"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open Logistics Portal
                      </a>
                    )}
                    {dispatchResult.logisticsPreviewUrl && (
                      <a
                        href={dispatchResult.logisticsPreviewUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Preview email sent to Logistics
                      </a>
                    )}
                  </div>
                </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  onClick={() => {
                    setIsSendingEmail(false);
                    setDispatchResult(null);
                    setEmailSupplier("");
                  }}
                  className="w-full text-xs"
                >
                  Understood & Close
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>
                  {selectedRfq?.includeLogistics === false
                    ? `Dispatch RFQ Link (TM Only) — ${selectedRfq?.manufacturer}`
                    : `Dispatch RFQ & Logistics Links — ${selectedRfq?.manufacturer}`}
                </DialogTitle>
                <DialogDescription>
                  {selectedRfq?.includeLogistics === false ? (
                    <>
                      A secure supplier portal link will be generated and dispatched for RFQ <strong>{selectedRfq?.id}</strong> strictly to the Tower Manufacturer (Logistics notification is disabled for this RFQ).
                    </>
                  ) : (
                    <>
                      Secure portal links will be generated and dispatched for RFQ <strong>{selectedRfq?.id}</strong> (both for the Tower Manufacturer and Logistics). You will get an instant preview of both links.
                    </>
                  )}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                {(() => {
                  const matchedMfr = manufacturers.find(
                    (m) => m.name.toLowerCase() === (selectedRfq?.manufacturer || "").toLowerCase()
                  );
                  const allContacts: any[] = matchedMfr?.contacts || [];
                  const rfqRecipients = allContacts.filter((c) => c.receivesRfq !== false && c.email);
                  const excludedContacts = allContacts.filter((c) => c.receivesRfq === false);
                  if (allContacts.length === 0) return null;
                  return (
                    <div className="space-y-2.5 p-3 rounded-lg border border-border bg-muted/20 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">
                          Registered Contacts ({selectedRfq?.manufacturer})
                        </span>
                        {rfqRecipients.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setEmailSupplier(rfqRecipients.map((c) => c.email).join(", "))}
                            className="text-[11px] font-semibold text-primary hover:underline"
                          >
                            Select all RFQ recipients ({rfqRecipients.length})
                          </button>
                        )}
                      </div>

                      {rfqRecipients.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {rfqRecipients.map((c, idx) => {
                            const isSelected = emailSupplier.includes(c.email);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setEmailSupplier(c.email)}
                                className={`px-2.5 py-1.5 rounded-md border text-left transition-all flex items-center gap-2 ${
                                  isSelected
                                    ? "border-emerald-500/60 bg-emerald-500/15 text-foreground"
                                    : "border-border bg-background hover:bg-muted"
                                }`}
                              >
                                <div>
                                  <div className="font-semibold text-[11px] flex items-center gap-1.5">
                                    <span>{c.name || "Contact"}</span>
                                    <Badge variant="outline" className="text-[9px] px-1 py-0 h-3.5 bg-emerald-500/15 text-emerald-500 border-emerald-500/30">
                                      RFQ Recipient
                                    </Badge>
                                  </div>
                                  <div className="text-[10px] text-muted-foreground font-mono">{c.email}</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-[11px] text-amber-500">
                          No contacts enabled for RFQ dispatches on this supplier. Enter an email manually below.
                        </p>
                      )}

                      {excludedContacts.length > 0 && (
                        <div className="pt-2 border-t border-border/60">
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-1">
                            Excluded from RFQ Dispatches (Contact Only):
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {excludedContacts.map((c, idx) => (
                              <span
                                key={idx}
                                className="px-2 py-0.5 rounded bg-muted/60 border border-border/60 text-[10px] text-muted-foreground"
                              >
                                {c.name || c.email} ({c.role || "Manager"}) — No RFQ
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">
                    Supplier Email Address
                  </label>
                  <Input
                    type="text"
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
                  Cancel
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
                          includeLogistics: selectedRfq.includeLogistics !== false,
                        },
                      });
                      setDispatchResult(res);
                      if (!res.logisticsSkipped) {
                        refreshTowerLogisticsRequests();
                      }
                    } catch (e: any) {
                      alert("Error sending email: " + e.message);
                    } finally {
                      setIsEmailing(false);
                    }
                  }}
                  disabled={!emailSupplier || isEmailing}
                >
                  {isEmailing
                    ? "Dispatching..."
                    : selectedRfq?.includeLogistics === false
                    ? "Dispatch RFQ Link (TM Only)"
                    : "Dispatch RFQ & Logistics Links"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* DIALOG: GSM EXTEND RFQ VALIDITY */}
      <Dialog open={isExtendModalOpen} onOpenChange={setIsExtendModalOpen}>
        <DialogContent className="sm:max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4.5 w-4.5 text-primary" />
              Extend RFQ Link Validity (GSM Only)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Manually extend the portal expiration date for{" "}
              <strong className="text-foreground">{selectedRfq?.project}</strong> ({selectedRfq?.manufacturer}). The supplier will receive an email confirming the new deadline.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 py-2 text-xs">
            {selectedRfq?.extensionRequestStatus === "pending" && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-1 text-amber-900 dark:text-amber-200">
                <div className="font-semibold">
                  Supplier Extension Request (+{selectedRfq.extensionRequestedDays || 7} days)
                </div>
                {selectedRfq.extensionRequestReason && (
                  <p className="text-[11px] opacity-90">{selectedRfq.extensionRequestReason}</p>
                )}
              </div>
            )}

            <div className="flex items-center justify-between rounded-md bg-muted/40 border border-border px-3 py-2">
              <span className="text-muted-foreground">Current Expiration:</span>
              <span className="font-mono font-bold text-foreground">
                {selectedRfq?.tokenExpiresAt ? selectedRfq.tokenExpiresAt.slice(0, 10) : "Not dispatched yet"}
              </span>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-foreground block">
                Additional Days to Add (1–90)
              </label>
              <Input
                type="number"
                min={1}
                max={90}
                value={extendDaysInput}
                onChange={(e) => setExtendDaysInput(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-foreground block">
                GSM Note / Audit Justification (optional)
              </label>
              <Input
                type="text"
                value={extendNoteInput}
                onChange={(e) => setExtendNoteInput(e.target.value)}
                placeholder="E.g. Approved 7-day extension for updated steel mill pricing"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsExtendModalOpen(false)}
              disabled={isExtendingValidity}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!selectedRfq || isExtendingValidity}
              onClick={async () => {
                if (!selectedRfq) return;
                const addDays = Math.max(1, Math.min(90, parseInt(extendDaysInput, 10) || 7));
                setIsExtendingValidity(true);
                try {
                  const res = await extendRfqValidity({
                    data: {
                      rfqId: selectedRfq.id,
                      additionalDays: addDays,
                      gsmUserName: currentUser?.name || "Conversion GSM",
                      gsmNote: extendNoteInput.trim() || undefined,
                      origin: window.location.origin,
                    },
                  });
                  setRfqs((prev) =>
                    prev.map((r) =>
                      r.id === selectedRfq.id
                        ? {
                            ...r,
                            tokenExpiresAt: res.newExpiresAt,
                            extensionRequestStatus: "approved",
                          }
                        : r
                    )
                  );
                  setSelectedRfq({
                    ...selectedRfq,
                    tokenExpiresAt: res.newExpiresAt,
                    extensionRequestStatus: "approved",
                  });
                  toast.success(
                    `Validity extended +${addDays} days (new deadline: ${res.newExpiresAt.slice(0, 10)}).${
                      res.emailSent ? " Supplier notified via email." : ""
                    }`
                  );
                  setIsExtendModalOpen(false);
                } catch (err: unknown) {
                  toast.error(
                    "Error extending RFQ validity: " + (err instanceof Error ? err.message : String(err))
                  );
                } finally {
                  setIsExtendingValidity(false);
                }
              }}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
            >
              <Clock className="h-3.5 w-3.5 mr-1.5" />
              {isExtendingValidity ? "Extending..." : "Confirm Validity Extension"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: REQUEST REVISED QUOTE (BAFO / NEXT VERSION) */}
      <Dialog open={isRequestRevisionModalOpen} onOpenChange={setIsRequestRevisionModalOpen}>
        <DialogContent className="sm:max-w-md bg-background border-border text-foreground">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <RotateCcw className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400" />
              Request Revised Quotation
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Reopen the Supplier Portal for <strong>{selectedRfq?.manufacturer}</strong> on{" "}
              <span className="font-mono">{selectedRfq?.id}</span>. Version{" "}
              <strong>v{selectedRfqVersions.length}</strong> stays preserved and immutable;{" "}
              <strong>v{selectedRfqVersions.length + 1}</strong> is only created if and when the
              supplier officially submits a revised offer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-foreground block">
                Portal Submission Window (Days)
              </label>
              <Input
                type="number"
                min={1}
                max={60}
                value={revisionDaysInput}
                onChange={(e) => setRevisionDaysInput(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-foreground block">
                Revision Note / Instructions to Supplier (optional)
              </label>
              <Input
                value={revisionReasonInput}
                onChange={(e) => setRevisionReasonInput(e.target.value)}
                placeholder="e.g. BAFO round — review conversion rates and delivery schedule"
                className="h-8 text-xs"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRequestRevisionModalOpen(false)}
              disabled={isRequestingRevision}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isRequestingRevision || !selectedRfq}
              onClick={async () => {
                if (!selectedRfq) return;
                const days = Math.max(1, Math.min(60, Math.round(Number(revisionDaysInput) || 7)));
                setIsRequestingRevision(true);
                try {
                  const res = await requestRevisedQuote({
                    data: {
                      rfqId: selectedRfq.id,
                      additionalDays: days,
                      reason: revisionReasonInput.trim() || undefined,
                      origin: typeof window !== "undefined" ? window.location.origin : undefined,
                      requestedBy: currentUser?.name || "Nordex Conversion GSM",
                    },
                  });
                  setRfqs((prev) =>
                    prev.map((r) =>
                      r.id === selectedRfq.id
                        ? {
                            ...r,
                            status: "En Re-negociación",
                            submittedAt: null,
                            tokenExpiresAt: res.newExpiresAt,
                          }
                        : r
                    )
                  );
                  setSelectedRfq({
                    ...selectedRfq,
                    status: "En Re-negociación",
                    submittedAt: null,
                    tokenExpiresAt: res.newExpiresAt,
                  });
                  getRfqAuditLogs({ data: { rfqId: selectedRfq.id } }).then(setAuditLogs);
                  toast.success(
                    `Portal reopened for revised quotation (v${res.retainedVersionCount} retained; deadline ${res.newExpiresAt.slice(0, 10)}).${
                      res.emailSent ? " Supplier notified via email." : ""
                    }`
                  );
                  setIsRequestRevisionModalOpen(false);
                } catch (err: unknown) {
                  toast.error(
                    "Could not request revised quote: " +
                      (err instanceof Error ? err.message : String(err))
                  );
                } finally {
                  setIsRequestingRevision(false);
                }
              }}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              {isRequestingRevision ? "Reopening..." : "Reopen Portal for Revised Quote"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: SCOPED COST DEVIATION (PRE-AWARD & POST-AWARD VP GOVERNANCE) */}
      {selectedRfq && (
        <RequestCostDeviationDialog
          open={isRequestDeviationModalOpen}
          onOpenChange={setIsRequestDeviationModalOpen}
          rfqId={selectedRfq.id}
          projectName={selectedRfq.project}
          manufacturerName={selectedRfq.manufacturer}
          isPostAward={selectedRfq.status === "Adjudicado"}
          availableInternalsComponents={[
            ...INTERNALS_COMPONENTS.map((c) => c.name),
            ...((selectedRfq.internalsContracts || []).map((c: any) =>
              String(c?.component || c?.category || c?.name || "").trim()
            )),
          ]}
          requestedBy={currentUser?.name || "Nordex Conversion GSM"}
          onCreated={(created) => {
            setSelectedRfqDeviations((prev) => [created, ...prev]);
            void refreshNotifications();
            getRfqAuditLogs({ data: { rfqId: selectedRfq.id } }).then(setAuditLogs);
          }}
        />
      )}

      {/* DIALOG SHEET: COMPARISON TCO */}
      <Sheet open={isComparingRfqs} onOpenChange={setIsComparingRfqs}>
        <SheetContent className="sm:max-w-[90vw] w-[95vw] overflow-y-auto bg-background border-border text-foreground z-[100]">
          <SheetHeader className="mb-6 border-b border-border pb-4">
            <SheetTitle className="text-foreground flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-blue-400" />
              Bid Comparison (TCO)
            </SheetTitle>
            <SheetDescription className="text-muted-foreground">
              Compare received quotes side by side for the same project and award to the best
              bidder. Lowest prices are highlighted in green and highest in red.
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-6">
            {(() => {
              const quotedCountByProject = new Map<string, number>();
              rfqs.forEach((r) => {
                if (r.status === "Cotizado") {
                  quotedCountByProject.set(r.project, (quotedCountByProject.get(r.project) || 0) + 1);
                }
              });
              const sortedProjectsForCompare = [...projectsDB].sort((a, b) => {
                const ca = quotedCountByProject.get(a.name) || 0;
                const cb = quotedCountByProject.get(b.name) || 0;
                if (ca !== cb) return cb - ca;
                return a.name.localeCompare(b.name);
              });

              return (
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="w-full sm:w-96 space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      Select Project to Compare
                    </label>
                    <select
                      value={compareSelectedProject}
                      onChange={(e) => setCompareSelectedProject(e.target.value)}
                      className="w-full h-9 text-xs bg-muted/50 rounded-md border border-border text-foreground px-2.5 focus:ring-primary"
                    >
                      <option value="">-- Select a Project --</option>
                      {sortedProjectsForCompare.map((p) => {
                        const qCount = quotedCountByProject.get(p.name) || 0;
                        return (
                          <option key={p.name} value={p.name}>
                            {p.name} ({qCount} {qCount === 1 ? "quote" : "quotes"})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {compareSelectedProject && (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={compareShowDetails ? "default" : "outline"}
                        onClick={() => setCompareShowDetails(true)}
                        className="h-8 text-xs"
                      >
                        Detailed Line-by-Line
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={!compareShowDetails ? "default" : "outline"}
                        onClick={() => setCompareShowDetails(false)}
                        className="h-8 text-xs"
                      >
                        Executive Summary
                      </Button>
                    </div>
                  )}
                </div>
              );
            })()}

            {compareSelectedProject &&
              (() => {
                const projectRfqs = rfqs.filter(
                  (r) => r.project === compareSelectedProject && r.status === "Cotizado",
                );

                if (projectRfqs.length === 0) {
                  return (
                    <div className="p-8 rounded-xl border border-dashed border-border bg-muted/20 text-center space-y-1.5">
                      <p className="text-sm font-semibold text-foreground">
                        No quoted offers available for {compareSelectedProject}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Once Tower Manufacturers submit their official quotations in the Supplier Portal, they will appear here side by side for TCO comparison.
                      </p>
                    </div>
                  );
                }

                const rfqMetrics = projectRfqs.map((r) => computeCompareRfqMetrics(r));

                const allLandedCosts = rfqMetrics.map((m) => m.totalLandedCost);
                const minLandedCost = Math.min(...allLandedCosts);
                const maxLandedCost = Math.max(...allLandedCosts);

                const allConvTotals = rfqMetrics.map((m) => m.quotedConversionTotal);
                const minConvTotal = Math.min(...allConvTotals);

                const allOthersSubtotals = rfqMetrics.map((m) => m.others.subtotal);
                const minOthersSubtotal = Math.min(...allOthersSubtotals);
                const maxOthersSubtotal = Math.max(...allOthersSubtotals);
                const hasAnyOthersLines = rfqMetrics.some((m) => m.others.lines.length > 0);
                const maxOthersSlots = hasAnyOthersLines
                  ? Math.max(2, ...rfqMetrics.map((m) => m.others.lines.length))
                  : 0;

                const hasAnyInternalsDeviations = rfqMetrics.some(
                  (m) => m.internalsDeviations.length > 0
                );
                const deviatedComponentNames = Array.from(
                  new Set(
                    rfqMetrics.flatMap((m) =>
                      m.internalsDeviations.map((row) => row.component)
                    )
                  )
                );

                const getMinMax = (values: number[]) => ({
                  min: Math.min(...values),
                  max: Math.max(...values),
                });

                const projObj = projectsDB.find((p) => p.name === compareSelectedProject);
                const lotQty = projObj?.qty || rfqMetrics[0]?.r.qty || 1;

                return (
                  <div className="border border-border rounded-xl overflow-x-auto shadow-sm bg-background">
                    <Table>
                      <TableHeader className="bg-muted/50 sticky top-0 z-10 shadow-xs">
                        <TableRow className="border-b border-border hover:bg-transparent">
                          <TableHead className="w-[290px] min-w-[260px] text-xs font-semibold text-muted-foreground bg-muted/50 py-4 px-4">
                            <div className="space-y-1">
                              <span className="font-bold text-foreground text-sm uppercase tracking-wide">
                                Landed Cost Breakdown
                              </span>
                              <p className="text-[11px] text-muted-foreground font-normal">
                                TM Conversion (incl. Others) + Direct Buy + Handling + Transport
                              </p>
                              <p className="text-[10.5px] font-mono text-muted-foreground/80">
                                Comparing {rfqMetrics.length} real {rfqMetrics.length === 1 ? "offer" : "offers"} · {lotQty} WTG
                              </p>
                            </div>
                          </TableHead>
                          {rfqMetrics.map((m) => {
                            const { r, totalLandedCost, isVerified, schedule, internalsDeviations } = m;
                            const isWinner = totalLandedCost === minLandedCost && rfqMetrics.length > 1;
                            const landedDelta = formatCostDelta(totalLandedCost, minLandedCost);

                            return (
                              <TableHead
                                key={r.id}
                                className={`min-w-[220px] text-xs font-semibold text-foreground text-right border-l border-border/50 py-4 px-4 align-top ${
                                  isWinner ? "bg-emerald-500/5" : "bg-muted/50"
                                }`}
                              >
                                <div className="flex flex-col items-end gap-1">
                                  <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                    <span className="text-[15px] font-bold text-foreground">
                                      {r.manufacturer}
                                    </span>
                                    {r.variantLabel && (
                                      <Badge variant="outline" className="text-[9.5px] px-1.5 py-0 font-mono font-semibold bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30">
                                        {r.variantLabel}
                                      </Badge>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-muted-foreground font-mono">
                                    {r.id}
                                  </span>

                                  {/* Commercial Terms Row: Incoterm + Conversion Currency/FX */}
                                  <div className="flex items-center justify-end gap-1 flex-wrap mt-0.5">
                                    <Badge
                                      variant="outline"
                                      className={`text-[10px] uppercase font-mono px-1.5 py-0.5 ${
                                        r.offeredIncoterm === "DAP"
                                          ? "bg-indigo-500/10 text-indigo-400 border-indigo-500/30"
                                          : r.offeredIncoterm === "FCA"
                                            ? "bg-sky-500/10 text-sky-400 border-sky-500/30"
                                            : "bg-muted text-muted-foreground border-border"
                                      }`}
                                    >
                                      {r.offeredIncoterm || "FCA"}
                                    </Badge>
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] font-mono px-1.5 py-0.5 bg-background text-muted-foreground border-border"
                                      title="Supplier quotation currency and FX rate"
                                    >
                                      {m.conversionCurrency === "EUR"
                                        ? "EUR"
                                        : `${m.conversionCurrency} @ ${m.conversionExchangeRate.toFixed(3)}`}
                                    </Badge>
                                  </div>

                                  {/* Supplier Offer Validity Badge */}
                                  {r.drawingSummary && (
                                    <Badge
                                      variant="outline"
                                      className="text-[9.5px] font-mono px-1.5 py-0.5 bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/25"
                                      title={
                                        r.isSnapshotFrozen
                                          ? `Frozen Drawing sent to ${r.manufacturer}: ${r.drawingSummary}`
                                          : `Engineering Drawing: ${r.drawingSummary}`
                                      }
                                    >
                                      {r.isSnapshotFrozen ? "🔒 " : ""}Drw: {r.drawingSummary}
                                    </Badge>
                                  )}
                                  {r.catalogUpdateAlert?.hasAnyUpdate && r.catalogUpdateAlert.summaryLabel && (
                                    <Badge
                                      variant="outline"
                                      className="text-[9.5px] px-1.5 py-0.5 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold"
                                      title={[
                                        "Master catalog changed after this RFQ was sent:",
                                        ...r.catalogUpdateAlert.tcoDiffs.map(
                                          (d) => `TCO ${d.label}: ${d.sentValue} → ${d.currentValue}`
                                        ),
                                        ...r.catalogUpdateAlert.drawingDiffs.map(
                                          (d) => `Drawing ${d.towerCode}: ${d.sentDrawing} → ${d.currentDrawing}`
                                        ),
                                      ].join("\n")}
                                    >
                                      ⚠ {r.catalogUpdateAlert.summaryLabel}
                                    </Badge>
                                  )}
                                  {(() => {
                                    const valEval = evaluateQuoteValidity({
                                      quoteValidityDays: r.quoteValidityDays,
                                      quoteValidUntil: r.quoteValidUntil,
                                      submittedAt: r.submittedAt,
                                    });
                                    if (!valEval.hasValidity || !valEval.validUntil) return null;
                                    const badgeCls =
                                      valEval.state === "expired"
                                        ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                        : valEval.state === "expiring_soon"
                                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30"
                                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
                                    return (
                                      <Badge
                                        variant="outline"
                                        className={`text-[9.5px] font-mono px-1.5 py-0.5 ${badgeCls}`}
                                        title={`Supplier quote valid for ${valEval.days ?? "—"} days (until ${formatIsoDateDmy(valEval.validUntil)})`}
                                      >
                                        {valEval.state === "expired"
                                          ? `Expired ${formatIsoDateDmy(valEval.validUntil)}`
                                          : `Valid ${valEval.days ? `${valEval.days}d · ` : ""}until ${formatIsoDateDmy(valEval.validUntil)}`}
                                      </Badge>
                                    );
                                  })()}

                                  {/* Schedule / EXW Status */}
                                  {schedule.status !== "not_provided" && (
                                    <Badge
                                      variant="outline"
                                      className={`text-[9.5px] font-mono px-1.5 py-0.5 ${
                                        schedule.status === "on_schedule"
                                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                                          : "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30"
                                      }`}
                                    >
                                      {schedule.status === "on_schedule"
                                        ? "EXW: On Schedule"
                                        : `EXW: ${schedule.shiftWeeks > 0 ? `+${schedule.shiftWeeks}` : schedule.shiftWeeks}w shift`}
                                    </Badge>
                                  )}

                                  {/* Internals TM Price Deviations Alert */}
                                  {internalsDeviations.length > 0 && (
                                    <Badge
                                      variant="outline"
                                      className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[9.5px] px-1.5 py-0.5 font-mono"
                                    >
                                      {internalsDeviations.length} Internals Price {internalsDeviations.length === 1 ? "Deviation" : "Deviations"}
                                    </Badge>
                                  )}

                                  {/* Volume Discount Badge */}
                                  {r.hasDiscount && (
                                    <Badge
                                      variant="outline"
                                      className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[9.5px] px-1.5 py-0.5"
                                      title={r.discountTerms || "Volume discount offered"}
                                    >
                                      Volume Discount
                                    </Badge>
                                  )}

                                  {/* Breakdown Verified or Warning Badge */}
                                  {isVerified ? (
                                    <Badge
                                      variant="outline"
                                      className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[9.5px] flex items-center gap-1"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      Verified
                                    </Badge>
                                  ) : (
                                    <Badge
                                      variant="outline"
                                      className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[9.5px] flex items-center gap-1"
                                    >
                                      <AlertTriangle className="h-3 w-3" />
                                      Check Breakdown
                                    </Badge>
                                  )}

                                  {/* Best Offer or Delta vs Best */}
                                  {isWinner ? (
                                    <Badge
                                      variant="default"
                                      className="mt-1 bg-emerald-600 hover:bg-emerald-600 text-white font-bold text-[10px] shadow-xs"
                                    >
                                      Best Landed Cost
                                    </Badge>
                                  ) : landedDelta && rfqMetrics.length > 1 ? (
                                    <span className="mt-1 text-[10px] font-mono font-semibold text-rose-600 dark:text-rose-400">
                                      +€ {landedDelta.diffEur.toLocaleString()} / tw
                                      {landedDelta.pct !== null ? ` (+${landedDelta.pct}%)` : ""}
                                    </span>
                                  ) : null}
                                </div>
                              </TableHead>
                            );
                          })}
                        </TableRow>
                      </TableHeader>

                      <TableBody>
                        {/* ═══════════════════════════════════════════════════════ */}
                        {/* SECTION 1: QUOTED CONVERSION SCOPE (ALL 5 CATEGORIES)  */}
                        {/* ═══════════════════════════════════════════════════════ */}
                        <TableRow className="bg-primary/5">
                          <TableCell
                            colSpan={rfqMetrics.length + 1}
                            className="py-2 px-4 text-xs font-bold text-primary uppercase tracking-wider border-y border-primary/10"
                          >
                            1. Quoted Conversion Scope (TM Competitive Labor, Materials &amp; Others)
                          </TableCell>
                        </TableRow>

                        {COMPARE_STANDARD_CATEGORIES.map((cat) => {
                          const catSubtotals = new Array<number>(rfqMetrics.length).fill(0);
                          const rowsData = cat.keys.map((key) => {
                            const entries = rfqMetrics.map((m) => {
                              const found = m.standardConversionMap.get(key.toLowerCase());
                              return found || { cost: 0, comments: "" };
                            });
                            entries.forEach((e, i) => {
                              catSubtotals[i] += e.cost;
                            });
                            return { key, entries };
                          });

                          return (
                            <Fragment key={cat.id}>
                              {compareShowDetails && (
                                <TableRow className="bg-muted/20">
                                  <TableCell
                                    colSpan={rfqMetrics.length + 1}
                                    className="py-1.5 px-6 text-[11px] font-bold text-muted-foreground uppercase tracking-wider"
                                  >
                                    {cat.number}. {cat.name}
                                  </TableCell>
                                </TableRow>
                              )}

                              {compareShowDetails &&
                                rowsData.map(({ key, entries }) => {
                                  const rowValues = entries.map((e) => e.cost);
                                  const { min, max } = getMinMax(rowValues);
                                  const allSame = min === max;

                                  return (
                                    <TableRow
                                      key={key}
                                      className="border-b border-border/30 hover:bg-muted/20"
                                    >
                                      <TableCell className="text-[12px] font-medium text-muted-foreground/90 pl-8">
                                        {key}
                                      </TableCell>
                                      {entries.map((entry, idx) => {
                                        const val = entry.cost;
                                        const delta = !allSame ? formatCostDelta(val, min) : null;
                                        let colorContent = (
                                          <span className="font-mono text-foreground">
                                            € {val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                          </span>
                                        );

                                        if (!allSame && val === min && val > 0) {
                                          colorContent = (
                                            <span className="inline-flex items-center font-mono bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold px-2 py-0.5 rounded-md ring-1 ring-emerald-500/30">
                                              <ArrowUpRight className="inline h-3 w-3 mr-1 rotate-90 opacity-70" />
                                              € {val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                          );
                                        } else if (!allSame && val === max && val > 0) {
                                          colorContent = (
                                            <span className="font-mono text-rose-600 dark:text-rose-400 font-bold">
                                              € {val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                          );
                                        }

                                        return (
                                          <TableCell
                                            key={idx}
                                            className="text-xs text-right border-l border-border/30 align-top py-2"
                                          >
                                            <div className="flex flex-col items-end">
                                              {colorContent}
                                              {delta && (
                                                <div
                                                  className={`text-[10px] mt-0.5 font-mono leading-tight ${
                                                    val === max
                                                      ? "text-rose-600/85 dark:text-rose-400/85 font-semibold"
                                                      : "text-muted-foreground/75"
                                                  }`}
                                                >
                                                  +€ {delta.diffEur.toLocaleString()}
                                                  {delta.pct !== null ? ` (+${delta.pct}%)` : ""}
                                                </div>
                                              )}
                                              {entry.comments && (
                                                <span
                                                  className="mt-1 text-[10px] italic text-muted-foreground max-w-[210px] text-right leading-snug"
                                                  title={entry.comments}
                                                >
                                                  &ldquo;{entry.comments}&rdquo;
                                                </span>
                                              )}
                                            </div>
                                          </TableCell>
                                        );
                                      })}
                                    </TableRow>
                                  );
                                })}

                              <TableRow className="border-b-2 border-border/50 bg-muted/10">
                                <TableCell className="text-xs font-semibold text-foreground text-right pr-4">
                                  Subtotal {cat.number}. {cat.name}
                                </TableCell>
                                {catSubtotals.map((subVal, idx) => (
                                  <TableCell
                                    key={`sub-${cat.id}-${idx}`}
                                    className="text-xs font-mono font-semibold text-foreground text-right border-l border-border/50 bg-muted/20"
                                  >
                                    € {subVal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </TableCell>
                                ))}
                              </TableRow>
                            </Fragment>
                          );
                        })}

                        {/* CATEGORY 5: OTHERS (SUPPLIER-DEFINED ADDITIONAL LINES) */}
                        {compareShowDetails && (
                          <TableRow className="bg-muted/20">
                            <TableCell
                              colSpan={rfqMetrics.length + 1}
                              className="py-1.5 px-6 text-[11px] font-bold text-muted-foreground uppercase tracking-wider"
                            >
                              5. Others (TM Additional Lines — Max 2 per Supplier)
                            </TableCell>
                          </TableRow>
                        )}

                        {compareShowDetails && !hasAnyOthersLines && (
                          <TableRow className="border-b border-border/30">
                            <TableCell className="text-[12px] italic text-muted-foreground pl-8">
                              No additional &ldquo;Others&rdquo; lines submitted
                            </TableCell>
                            {rfqMetrics.map((m) => (
                              <TableCell
                                key={`no-other-${m.r.id}`}
                                className="text-xs text-right font-mono text-muted-foreground border-l border-border/30"
                              >
                                —
                              </TableCell>
                            ))}
                          </TableRow>
                        )}

                        {compareShowDetails &&
                          hasAnyOthersLines &&
                          Array.from({ length: maxOthersSlots }).map((_, slotIdx) => (
                            <TableRow
                              key={`others-slot-${slotIdx}`}
                              className="border-b border-border/30 hover:bg-muted/20"
                            >
                              <TableCell className="text-[12px] font-medium text-muted-foreground/90 pl-8 align-top py-2.5">
                                Other Line #{slotIdx + 1}
                                <span className="block text-[10px] text-muted-foreground/70 font-normal">
                                  Supplier-specific item
                                </span>
                              </TableCell>
                              {rfqMetrics.map((m) => {
                                const line = m.others.lines[slotIdx];
                                if (!line) {
                                  return (
                                    <TableCell
                                      key={`other-${slotIdx}-${m.r.id}`}
                                      className="text-xs text-right font-mono text-muted-foreground border-l border-border/30 align-top py-2.5"
                                    >
                                      —
                                    </TableCell>
                                  );
                                }
                                return (
                                  <TableCell
                                    key={`other-${slotIdx}-${m.r.id}`}
                                    className="text-xs text-right border-l border-border/30 align-top py-2.5"
                                  >
                                    <div className="flex flex-col items-end gap-0.5">
                                      <span className="text-[11.5px] font-semibold text-[#0D3A6B] dark:text-blue-300 text-right">
                                        {line.label}
                                      </span>
                                      <span className="font-mono font-bold text-foreground">
                                        € {line.cost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                      </span>
                                      {line.comments && (
                                        <span className="text-[10px] italic text-muted-foreground max-w-[220px] text-right leading-snug">
                                          &ldquo;{line.comments}&rdquo;
                                        </span>
                                      )}
                                    </div>
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          ))}

                        {/* Subtotal 5. Others */}
                        <TableRow className="border-b-2 border-border/50 bg-muted/10">
                          <TableCell className="text-xs font-semibold text-foreground text-right pr-4">
                            Subtotal 5. Others
                          </TableCell>
                          {rfqMetrics.map((m, idx) => {
                            const val = m.others.subtotal;
                            const allSameOthers = minOthersSubtotal === maxOthersSubtotal;
                            const delta = !allSameOthers ? formatCostDelta(val, minOthersSubtotal) : null;
                            return (
                              <TableCell
                                key={`sub-others-${idx}`}
                                className="text-xs font-mono font-semibold text-right border-l border-border/50 bg-muted/20"
                              >
                                <span
                                  className={
                                    !allSameOthers && val === maxOthersSubtotal && val > 0
                                      ? "text-rose-600 dark:text-rose-400 font-bold"
                                      : !allSameOthers && val === minOthersSubtotal
                                        ? "text-emerald-700 dark:text-emerald-400 font-bold"
                                        : "text-foreground"
                                  }
                                >
                                  € {val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                                {delta && (
                                  <span className="block text-[10px] font-normal text-muted-foreground">
                                    +€ {delta.diffEur.toLocaleString()}
                                    {delta.pct !== null ? ` (+${delta.pct}%)` : ""}
                                  </span>
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>

                        {/* Quoted Conversion Subtotal Row */}
                        <TableRow className="bg-primary/10 border-y-2 border-primary/20">
                          <TableCell className="text-xs font-bold text-primary uppercase tracking-wide">
                            Subtotal Quoted Conversion (All 5 Categories)
                          </TableCell>
                          {rfqMetrics.map((m, idx) => {
                            const isMinConv =
                              m.quotedConversionTotal === minConvTotal && rfqMetrics.length > 1;
                            const convDelta = formatCostDelta(m.quotedConversionTotal, minConvTotal);
                            return (
                              <TableCell
                                key={`conv-sub-${idx}`}
                                className={`text-xs font-mono font-bold text-right border-l border-border/50 ${
                                  isMinConv ? "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10" : "text-foreground"
                                }`}
                              >
                                € {m.quotedConversionTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                {isMinConv ? (
                                  <span className="block text-[9.5px] font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                                    Lowest Conversion Bid
                                  </span>
                                ) : convDelta && rfqMetrics.length > 1 ? (
                                  <span className="block text-[10px] font-normal text-rose-600/85 dark:text-rose-400/85">
                                    +€ {convDelta.diffEur.toLocaleString()}
                                    {convDelta.pct !== null ? ` (+${convDelta.pct}%)` : ""}
                                  </span>
                                ) : null}
                              </TableCell>
                            );
                          })}
                        </TableRow>

                        {/* ═══════════════════════════════════════════════════════ */}
                        {/* SECTION 2: DIRECT BUY MATERIALS (LANDED SCOPE)         */}
                        {/* ═══════════════════════════════════════════════════════ */}
                        <TableRow className="bg-primary/5">
                          <TableCell
                            colSpan={rfqMetrics.length + 1}
                            className="py-2 px-4 text-xs font-bold text-primary uppercase tracking-wider border-y border-primary/10"
                          >
                            2. Direct Buy Materials (Quoted Landed Scope &amp; TM Price Deviations)
                          </TableCell>
                        </TableRow>

                        <TableRow className="border-b border-border/30 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground pl-8">
                            Steel Heavy Plates (incl. Gross Tonnage &amp; Scrap %)
                          </TableCell>
                          {rfqMetrics.map((m, idx) => (
                            <TableCell
                              key={`steel-${idx}`}
                              className="text-xs font-mono text-foreground text-right border-l border-border/30 align-top py-2"
                            >
                              <div>
                                € {m.steelCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                              {(m.r.grossSteel || m.r.scrapRate !== undefined) && (
                                <span className="block text-[10px] text-muted-foreground">
                                  Gross: {m.r.grossSteel ? `${m.r.grossSteel.toLocaleString()} t` : "—"} · Scrap: {m.r.scrapRate ?? 3}%
                                </span>
                              )}
                            </TableCell>
                          ))}
                        </TableRow>

                        <TableRow className="border-b border-border/30 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground pl-8">
                            Forged Flanges Set
                          </TableCell>
                          {rfqMetrics.map((m, idx) => (
                            <TableCell
                              key={`flanges-${idx}`}
                              className="text-xs font-mono text-foreground text-right border-l border-border/30"
                            >
                              € {m.flangesCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </TableCell>
                          ))}
                        </TableRow>

                        <TableRow className="border-b border-border/30 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground pl-8">
                            Door Frame Set
                          </TableCell>
                          {rfqMetrics.map((m, idx) => (
                            <TableCell
                              key={`df-${idx}`}
                              className="text-xs font-mono text-foreground text-right border-l border-border/30"
                            >
                              € {m.doorFramesCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </TableCell>
                          ))}
                        </TableRow>

                        <TableRow className="border-b border-border/30 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground pl-8 align-top py-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span>Tower Internals Package</span>
                              {hasAnyInternalsDeviations && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCompareShowInternalsDeviations((prev) => !prev)
                                  }
                                  className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 underline cursor-pointer"
                                >
                                  {compareShowInternalsDeviations ? "Hide TM deviations" : "Show TM deviations"}
                                </button>
                              )}
                            </div>
                          </TableCell>
                          {rfqMetrics.map((m, idx) => {
                            const dev = m.internalsSummary.totalDeviationPerTower;
                            return (
                              <TableCell
                                key={`internals-${idx}`}
                                className="text-xs font-mono text-foreground text-right border-l border-border/30 align-top py-2"
                              >
                                <div>
                                  € {m.internalsCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                                {m.internalsDeviations.length > 0 && (
                                  <span
                                    className={`block text-[10px] font-semibold ${
                                      dev > 0
                                        ? "text-amber-700 dark:text-amber-400"
                                        : "text-emerald-700 dark:text-emerald-400"
                                    }`}
                                  >
                                    TM vs Nordex: {dev >= 0 ? "+" : ""}€ {dev.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </span>
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>

                        {/* Optional Drill-down: Tower Internals TM Price Deviations */}
                        {hasAnyInternalsDeviations &&
                          compareShowInternalsDeviations &&
                          deviatedComponentNames.map((compName) => (
                            <TableRow
                              key={`int-dev-${compName}`}
                              className="border-b border-border/20 bg-amber-500/[0.04]"
                            >
                              <TableCell className="text-[11px] text-amber-900 dark:text-amber-200 pl-12 align-top py-1.5">
                                ↳ Internals Deviation: <span className="font-semibold">{compName}</span>
                              </TableCell>
                              {rfqMetrics.map((m) => {
                                const row = m.internalsRows.find((r) => r.component === compName);
                                if (!row || !row.hasPriceDeviation) {
                                  return (
                                    <TableCell
                                      key={`int-dev-${compName}-${m.r.id}`}
                                      className="text-[11px] text-right font-mono text-muted-foreground border-l border-border/30 py-1.5"
                                    >
                                      Nordex Price
                                    </TableCell>
                                  );
                                }
                                return (
                                  <TableCell
                                    key={`int-dev-${compName}-${m.r.id}`}
                                    className="text-[11px] text-right border-l border-border/30 align-top py-1.5"
                                  >
                                    <div className="font-mono font-semibold text-foreground">
                                      € {row.nordexPriceEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} →{" "}
                                      <span
                                        className={
                                          row.priceDeviationEur > 0
                                            ? "text-amber-700 dark:text-amber-400"
                                            : "text-emerald-700 dark:text-emerald-400"
                                        }
                                      >
                                        € {(row.towerManufacturerPriceEur ?? row.nordexPriceEur).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (
                                        {row.priceDeviationEur >= 0 ? "+" : ""}€ {row.priceDeviationEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                                      </span>
                                    </div>
                                    {row.deviationReason && (
                                      <span className="block text-[10px] italic text-muted-foreground mt-0.5">
                                        &ldquo;{row.deviationReason}&rdquo;
                                      </span>
                                    )}
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          ))}

                        <TableRow className="border-b-2 border-border/50 bg-muted/10 font-semibold">
                          <TableCell className="text-xs font-semibold text-foreground text-right pr-4">
                            Subtotal Direct Buy Materials
                          </TableCell>
                          {rfqMetrics.map((m, idx) => (
                            <TableCell
                              key={`raw-sub-${idx}`}
                              className="text-xs font-mono font-semibold text-foreground text-right border-l border-border/50 bg-muted/20"
                            >
                              € {m.directBuyTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* ═══════════════════════════════════════════════════════ */}
                        {/* SECTION 3: LOGISTICS, HANDLING FEE & CBAM              */}
                        {/* ═══════════════════════════════════════════════════════ */}
                        <TableRow className="bg-primary/5">
                          <TableCell
                            colSpan={rfqMetrics.length + 1}
                            className="py-2 px-4 text-xs font-bold text-primary uppercase tracking-wider border-y border-primary/10"
                          >
                            3. Handling Fee, Logistics &amp; External Tariffs
                          </TableCell>
                        </TableRow>

                        {/* Handling Fee */}
                        <TableRow className="border-b border-border/30 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground pl-8">
                            <div>
                              <span>Nordex Handling Fee ({Math.round((rfqMetrics[0]?.handlingFeeRate || 0.02) * 100)}% on Direct Buy)</span>
                              <span className="block text-[10px] text-muted-foreground/75">
                                Applied strictly to Direct Buy components (TM labor exempt)
                              </span>
                            </div>
                          </TableCell>
                          {rfqMetrics.map((m, idx) => (
                            <TableCell
                              key={`hf-${idx}`}
                              className="text-xs font-mono text-foreground text-right border-l border-border/30 align-middle"
                            >
                              € {m.handlingFeeAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* Heavy Transport Freight */}
                        <TableRow className="border-b border-border/30 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground pl-8">
                            <div>
                              <span>Tower Heavy Transport Freight</span>
                              <span className="block text-[10px] text-muted-foreground/75">
                                Fabricator facility to destination port / site
                              </span>
                            </div>
                          </TableCell>
                          {rfqMetrics.map((m, idx) => (
                            <TableCell
                              key={`transport-${idx}`}
                              className="text-xs font-mono text-foreground text-right border-l border-border/30 align-middle"
                            >
                              € {m.towerTransportCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              <span className="block text-[10px] font-sans text-muted-foreground">
                                Incoterm: {m.r.offeredIncoterm || "FCA"}
                              </span>
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* Additional Logistics entered by Tower Manufacturer (classified under Logistics, never Conversion) */}
                        {rfqMetrics.some((m) => m.additionalLogisticsCost > 0) && (
                          <TableRow className="border-b border-border/30 bg-[#0D3A6B]/5 hover:bg-transparent">
                            <TableCell className="text-xs font-semibold text-[#0D3A6B] dark:text-blue-300 pl-8">
                              <div>
                                <span>Additional Logistics (Tower Manufacturer)</span>
                                <span className="block text-[10px] font-normal text-muted-foreground">
                                  Classified under Logistics (excluded from Conversion)
                                </span>
                              </div>
                            </TableCell>
                            {rfqMetrics.map((m, idx) => (
                              <TableCell
                                key={`add-log-${idx}`}
                                className="text-xs font-mono font-semibold text-[#0D3A6B] dark:text-blue-300 text-right border-l border-border/30 align-middle"
                              >
                                {m.additionalLogisticsCost > 0 ? (
                                  <>
                                    € {m.additionalLogisticsCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    <span className="block text-[10px] font-sans font-normal text-muted-foreground">
                                      Total Logistics: € {m.totalLogisticsCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-muted-foreground font-normal">€ 0.00</span>
                                )}
                              </TableCell>
                            ))}
                          </TableRow>
                        )}

                        {/* CBAM Notice */}
                        <TableRow className="border-b border-border/30 hover:bg-transparent">
                          <TableCell className="text-xs font-medium text-muted-foreground pl-8">
                            <div>
                              <span>CBAM Carbon Border Tariffs</span>
                              <span className="block text-[10px] text-muted-foreground/75">
                                EU Carbon Border Adjustment Mechanism
                              </span>
                            </div>
                          </TableCell>
                          {rfqMetrics.map((_, idx) => (
                            <TableCell
                              key={`cbam-${idx}`}
                              className="text-[11px] text-muted-foreground text-right border-l border-border/30 italic"
                            >
                              Externally Governed (ESG Portal)
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* ═══════════════════════════════════════════════════════ */}
                        {/* SECTION 4: TOWER COST & FINAL LANDED COST              */}
                        {/* ═══════════════════════════════════════════════════════ */}
                        {/* Tower Cost */}
                        <TableRow className="bg-muted/30 border-t border-border">
                          <TableCell className="text-xs font-bold text-foreground py-3 uppercase">
                            Total Tower Cost (€/tower)
                            <span className="block text-[10px] text-muted-foreground font-normal">
                              Direct Buy + Handling Fee + Quoted TM Conversion (incl. Others)
                            </span>
                          </TableCell>
                          {rfqMetrics.map((m, idx) => (
                            <TableCell
                              key={`tc-${idx}`}
                              className="text-sm font-mono font-bold text-foreground text-right border-l border-border/50 py-3"
                            >
                              € {m.towerCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </TableCell>
                          ))}
                        </TableRow>

                        {/* Total Landed Cost (Main Winner Row) */}
                        <TableRow className="bg-muted/60 border-y-2 border-border">
                          <TableCell className="text-sm font-black text-foreground py-5 uppercase">
                            <div className="flex items-center gap-2">
                              <Target className="h-4 w-4 text-primary" />
                              <span>TOTAL LANDED COST (€/tower)</span>
                            </div>
                            <span className="block text-[10.5px] text-muted-foreground font-normal">
                              Formula: Tower Cost + Tower Transport Freight
                            </span>
                          </TableCell>
                          {rfqMetrics.map((m) => {
                            const isMin = m.totalLandedCost === minLandedCost && rfqMetrics.length > 1;
                            const isMax = m.totalLandedCost === maxLandedCost && rfqMetrics.length > 1;
                            const delta = formatCostDelta(m.totalLandedCost, minLandedCost);

                            return (
                              <TableCell
                                key={`landed-${m.r.id}`}
                                className={`text-right border-l border-border/50 p-4 align-top transition-all ${
                                  isMin ? "bg-emerald-500/15 ring-2 ring-inset ring-emerald-500/40" : ""
                                }`}
                              >
                                <div
                                  className={`text-xl font-mono font-black ${
                                    isMin
                                      ? "text-emerald-700 dark:text-emerald-400"
                                      : isMax
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-foreground"
                                  }`}
                                >
                                  {isMin && (
                                    <Award className="inline h-5 w-5 mr-1 text-emerald-600 dark:text-emerald-400 align-text-bottom" />
                                  )}
                                  € {m.totalLandedCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </div>
                                {isMin ? (
                                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold uppercase tracking-wider block mt-1">
                                    Lowest Landed Cost
                                  </span>
                                ) : delta && rfqMetrics.length > 1 ? (
                                  <span className="text-[10.5px] font-mono font-semibold text-rose-600 dark:text-rose-400 block mt-1">
                                    +€ {delta.diffEur.toLocaleString()} / tw
                                    {delta.pct !== null ? ` (+${delta.pct}%)` : ""}
                                  </span>
                                ) : null}
                              </TableCell>
                            );
                          })}
                        </TableRow>

                        {/* Total Project Landed Cost (Full Lot Budget) */}
                        <TableRow className="bg-muted/40 border-b border-border">
                          <TableCell className="text-xs font-bold text-foreground py-3">
                            <div>
                              <span className="uppercase">Total Project Landed Cost (€)</span>
                              <span className="block text-[10px] text-muted-foreground font-normal">
                                Entire Lot ({lotQty} WTG Towers)
                              </span>
                            </div>
                          </TableCell>
                          {rfqMetrics.map((m, idx) => {
                            const totalProjectLanded = m.totalLandedCost * lotQty;
                            const bestProjectLanded = minLandedCost * lotQty;
                            const projectDelta = formatCostDelta(totalProjectLanded, bestProjectLanded);
                            const isMin = m.totalLandedCost === minLandedCost && rfqMetrics.length > 1;

                            return (
                              <TableCell
                                key={`proj-landed-${idx}`}
                                className={`text-xs font-mono font-bold text-right border-l border-border/50 py-3 ${
                                  isMin ? "text-emerald-700 dark:text-emerald-400" : "text-foreground"
                                }`}
                              >
                                € {Math.round(totalProjectLanded).toLocaleString()}
                                {projectDelta && rfqMetrics.length > 1 && (
                                  <span className="block text-[10px] font-normal text-rose-600/85 dark:text-rose-400/85">
                                    +€ {Math.round(projectDelta.diffEur).toLocaleString()} vs best
                                  </span>
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>

                        {/* SECTION 5: ADDITIONAL / OPTIONAL COSTS (SEPARATE OPTIONAL SCOPE) */}
                        {(() => {
                          const maxAdditionalSlots = Math.max(
                            0,
                            ...rfqMetrics.map((m) => m.additionalCosts.length)
                          );
                          if (maxAdditionalSlots === 0) return null;
                          return (
                            <>
                              <TableRow className="bg-primary/5">
                                <TableCell
                                  colSpan={rfqMetrics.length + 1}
                                  className="py-2 px-4 text-xs font-bold text-primary uppercase tracking-wider border-y border-primary/10"
                                >
                                  5. Additional / Optional Costs (Separate Optional Scope — Max 10 per Supplier)
                                </TableCell>
                              </TableRow>
                              {Array.from({ length: maxAdditionalSlots }).map((_, slotIdx) => (
                                <TableRow
                                  key={`add-slot-${slotIdx}`}
                                  className="border-b border-border/30 hover:bg-muted/20"
                                >
                                  <TableCell className="text-[12px] font-medium text-muted-foreground/90 pl-8 align-top py-2">
                                    Additional Cost #{slotIdx + 1}
                                  </TableCell>
                                  {rfqMetrics.map((m) => {
                                    const item = m.additionalCosts[slotIdx];
                                    if (!item) {
                                      return (
                                        <TableCell
                                          key={`add-${slotIdx}-${m.r.id}`}
                                          className="text-xs text-right font-mono text-muted-foreground border-l border-border/30 py-2"
                                        >
                                          —
                                        </TableCell>
                                      );
                                    }
                                    return (
                                      <TableCell
                                        key={`add-${slotIdx}-${m.r.id}`}
                                        className="text-xs text-right border-l border-border/30 align-top py-2"
                                      >
                                        <div className="flex flex-col items-end gap-0.5">
                                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                            <Badge
                                              variant="outline"
                                              className={`text-[9px] py-0 px-1 h-4 font-mono ${
                                                item.category === "logistics"
                                                  ? "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30 font-semibold"
                                                  : "text-muted-foreground"
                                              }`}
                                            >
                                              {item.category === "logistics" ? "Logistics" : "Optional"}
                                            </Badge>
                                            <span className="text-[11.5px] font-semibold text-[#0D3A6B] dark:text-blue-300 text-right">
                                              {item.description || `Item #${slotIdx + 1}`}
                                            </span>
                                          </div>
                                          <span className="font-mono font-bold text-foreground">
                                            € {item.costPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tw
                                          </span>
                                          {item.notes && (
                                            <span className="text-[10px] italic text-muted-foreground max-w-[220px] text-right leading-snug">
                                              &ldquo;{item.notes}&rdquo;
                                            </span>
                                          )}
                                        </div>
                                      </TableCell>
                                    );
                                  })}
                                </TableRow>
                              ))}
                              <TableRow className="bg-muted/30 border-b-2 border-border font-bold">
                                <TableCell className="text-xs font-bold text-foreground py-2.5 uppercase">
                                  Total Additional / Optional Costs
                                  <span className="block text-[10px] text-muted-foreground font-normal">
                                    Per Tower &amp; Entire Lot ({lotQty} WTG)
                                  </span>
                                </TableCell>
                                {rfqMetrics.map((m, idx) => {
                                  const perTw = m.additionalCostsSummary.totalPerTower;
                                  const perProj = perTw * lotQty;
                                  return (
                                    <TableCell
                                      key={`add-tot-${idx}`}
                                      className="text-xs font-mono font-bold text-right border-l border-border/50 py-2.5 text-[#0D3A6B] dark:text-blue-300"
                                    >
                                      <div>
                                        € {perTw.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tw
                                      </div>
                                      <span className="block text-[10px] text-muted-foreground font-semibold">
                                        € {Math.round(perProj).toLocaleString()} ({lotQty} WTG)
                                      </span>
                                    </TableCell>
                                  );
                                })}
                              </TableRow>
                            </>
                          );
                        })()}

                        {/* Award Offer Actions */}
                        <TableRow className="bg-muted/20">
                          <TableCell className="text-xs font-bold text-muted-foreground py-4">
                            Procurement Action
                          </TableCell>
                          {rfqMetrics.map((m) => {
                            const { r } = m;
                            const isMin = m.totalLandedCost === minLandedCost && rfqMetrics.length > 1;

                            return (
                              <TableCell
                                key={`action-${r.id}`}
                                className="text-right border-l border-border/50 p-4"
                              >
                                <Button
                                  onClick={() => {
                                    if (projObj) {
                                      const projectTotalQty = projObj.qty || r.qty || 1;
                                      const alreadyAwardedQty = rfqs
                                        .filter(
                                          (rfq) =>
                                            rfq.project === compareSelectedProject &&
                                            rfq.status === "Adjudicado",
                                        )
                                        .reduce((sum, rfq) => sum + (rfq.qty || 0), 0);
                                      const maxAvailable = projectTotalQty - alreadyAwardedQty;

                                      if (maxAvailable <= 0) {
                                        alert("This project has already been fully awarded.");
                                        return;
                                      }

                                      setSplitAwardTarget({
                                        rfqId: r.id,
                                        projectRfqs,
                                        maxQty: maxAvailable,
                                        projName: projObj.name,
                                        manuName: r.manufacturer,
                                      });
                                      setSplitAwardQty(maxAvailable);
                                      setSplitAwardDialogOpen(true);
                                    }
                                  }}
                                  className={`w-full h-10 shadow-lg font-bold tracking-wide transition-all ${
                                    isMin
                                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/25 ring-2 ring-emerald-500/50"
                                      : "bg-primary hover:bg-primary/90"
                                  }`}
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

      {/* DIALOG SHEET 3: CREATE NEW RFQ - 4-TAB MODULAR WORKBENCH (ZERO EXCESS SCROLL) */}
      <Sheet open={isCreatingRfq} onOpenChange={(open) => {
        if (!open) {
          handleAttemptCloseSheet();
        } else {
          setIsCreatingRfq(true);
        }
      }}>
        <SheetContent
          onInteractOutside={(e) => {
            if (overridePrompt.open || isNewPortDialogOpen || isComparingRfqs || isUnsavedChangesDialogOpen) {
              e.preventDefault();
              return;
            }
            const target = e.target as HTMLElement | null;
            if (target?.closest?.('[role="dialog"], [role="alertdialog"], [data-radix-portal], [data-radix-popper-content-wrapper]')) {
              e.preventDefault();
              return;
            }
            if (newRfqProjectName) {
              e.preventDefault();
              setIsUnsavedChangesDialogOpen(true);
            }
          }}
          onEscapeKeyDown={(e) => {
            if (overridePrompt.open || isNewPortDialogOpen || isComparingRfqs || isUnsavedChangesDialogOpen) {
              e.preventDefault();
              return;
            }
            if (newRfqProjectName) {
              e.preventDefault();
              setIsUnsavedChangesDialogOpen(true);
            }
          }}
          className="w-[96vw] max-w-[1440px] sm:max-w-[1440px] h-full flex flex-col p-0 overflow-hidden bg-background border-l border-border text-foreground shadow-2xl"
        >
          <SheetHeader className="px-6 py-3 border-b border-border bg-muted/20 flex flex-row items-center justify-between shrink-0 space-y-0">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <FileText className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <SheetTitle className="text-base font-bold text-foreground">
                    {activeDraftId
                      ? `Editing Draft RFQ (${activeDraftId})`
                      : editingPendingRfqId
                      ? `Editing Pending RFQ (${editingPendingRfqId})`
                      : "Create & Dispatch RFQs (VEGA Workbench)"}
                  </SheetTitle>
                  {activeDraftId && (
                    <Badge className="bg-purple-500/20 text-purple-600 dark:text-purple-400 border-purple-500/30 text-[10px] font-semibold">
                      Draft Mode
                    </Badge>
                  )}
                  {editingPendingRfqId && (
                    <Badge className="bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[10px] font-semibold">
                      Edit Scope Mode
                    </Badge>
                  )}
                  {editingPendingRfqId && rfqs.find((r) => r.id === editingPendingRfqId)?.isSnapshotFrozen && (
                    <Badge
                      variant="outline"
                      className="bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30 text-[10px] font-mono gap-1"
                      title="TCO and Engineering Drawing snapshots are immutable once dispatched. Create a new RFQ to quote against updated specifications."
                    >
                      <Lock className="h-2.5 w-2.5" />
                      TCO &amp; Drawing Frozen
                    </Badge>
                  )}
                </div>
                <SheetDescription className="text-xs text-muted-foreground">
                  {activeDraftId
                    ? "Resuming a saved draft. You can update this draft or complete all required parameters to dispatch."
                    : editingPendingRfqId
                    ? "Modifying an open Pending RFQ. Saving will update the existing RFQ scope in-place."
                    : "Modular sourcing flow: Scope & partial lots, pre-allocated BOM contracts, multi-bidder dispatch & logistics."}
                </SheetDescription>
              </div>
            </div>
            {selectedProject && (
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs bg-background/80 py-1 px-2.5 flex items-center gap-1.5 font-mono">
                  <Globe className="h-3 w-3 text-primary" />
                  <span>Site: {selectedProject.installationCountry || selectedProject.country || "—"}</span>
                </Badge>
              </div>
            )}
          </SheetHeader>

          <RfqDispatchModeSelector
            value={rfqDispatchMode}
            disabled={Boolean(editingPendingRfqId)}
            onChange={(nextMode) => {
              setRfqDispatchMode(nextMode);
              if (
                isLogisticsOnlyMode(nextMode) &&
                rfqModalTab !== "scope" &&
                rfqModalTab !== "manufacturers"
              ) {
                setRfqModalTab("manufacturers");
              }
            }}
          />

          <form onSubmit={handleCreateRfq} className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <Tabs
              value={rfqModalTab}
              onValueChange={(val) => setRfqModalTab(val as any)}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              {/* TOP TABS NAVIGATION STRIP */}
              <div className="px-6 py-2.5 border-b border-border bg-muted/30 flex items-center justify-between shrink-0">
                <TabsList className="h-9 bg-muted/60 p-1 gap-1">
                  <TabsTrigger value="scope" className="text-xs h-7 px-3.5 flex items-center gap-2">
                    <Target className="h-3.5 w-3.5 text-primary" />
                    <span>1. Scope & Demand</span>
                    {newRfqProjectName && (
                      <Badge variant="secondary" className="text-[10px] h-4 px-1.5 bg-background text-foreground font-mono">
                        {newRfqQty} WTG
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="manufacturers" className="text-xs h-7 px-3.5 flex items-center gap-2">
                    {isLogisticsOnlyMode(rfqDispatchMode) ? (
                      <Truck className="h-3.5 w-3.5 text-[#0D3A6B] dark:text-blue-400" />
                    ) : (
                      <Factory className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span>
                      {isLogisticsOnlyMode(rfqDispatchMode)
                        ? "2. Origin Factories & Logistics Notes"
                        : "2. Manufacturer Dispatch"}
                    </span>
                    <Badge
                      variant="secondary"
                      className={`text-[10px] h-4 px-1.5 font-mono ${
                        newRfqManufacturers.length > 0
                          ? "bg-emerald-500/20 text-emerald-400 font-bold"
                          : "bg-background text-muted-foreground"
                      }`}
                    >
                      {isLogisticsOnlyMode(rfqDispatchMode)
                        ? normalizeBaseManufacturerNames(newRfqManufacturers).length
                        : newRfqManufacturers.length}{" "}
                      selected
                    </Badge>
                  </TabsTrigger>
                  {!isLogisticsOnlyMode(rfqDispatchMode) && (
                  <TabsTrigger value="contracts" className="text-xs h-7 px-3.5 flex items-center gap-2">
                    <ClipboardList className="h-3.5 w-3.5 text-blue-400" />
                    <span>3. Direct Buy & Contracts</span>
                    <Badge variant="secondary" className="text-[10px] h-4 px-1.5 bg-background text-foreground font-mono">
                      €{Math.round(internalsBreakdownSummary.grandTotalWithExtra).toLocaleString()}
                    </Badge>
                    {missingDirectBuyGaps.length > 0 && (
                      <Badge
                        variant="outline"
                        className="text-[9.5px] h-4 px-1.5 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold"
                        title="Missing Direct Buy price lists detected (non-blocking — responsible teams will be notified in-app)"
                      >
                        {missingDirectBuyGaps.length} missing
                      </Badge>
                    )}
                  </TabsTrigger>
                  )}
                  {!isLogisticsOnlyMode(rfqDispatchMode) && (
                  <TabsTrigger value="schedule" className="text-xs h-7 px-3.5 flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                    <span>4. Capacity Planning</span>
                  </TabsTrigger>
                  )}
                  {!isLogisticsOnlyMode(rfqDispatchMode) && (
                  <TabsTrigger value="tco" className="text-xs h-7 px-3.5 flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-amber-400" />
                    <span>5. TCO</span>
                    {projectTco?.tcoFile ? (
                      <Badge variant="secondary" className="text-[10px] h-4 px-1.5 bg-emerald-500/20 text-emerald-400 font-mono font-bold">
                        {projectTco.specs?.tcoRevision || "Linked"}
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px] h-4 px-1.5 bg-background text-muted-foreground font-mono">
                        TCO
                      </Badge>
                    )}
                  </TabsTrigger>
                  )}
                </TabsList>

                {incompleteProjectWarning && (
                  <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-500/10 px-3 py-1 rounded-md border border-amber-500/30">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    <span>Incomplete Master Specs ({incompleteProjectWarning})</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setBypassWarning(true)}
                      className="h-5 px-1.5 text-[10px] text-amber-300 hover:bg-amber-500/20"
                    >
                      Bypass
                    </Button>
                  </div>
                )}
              </div>

              {/* TAB 1: SCOPE & PROJECT DEMAND */}
              <TabsContent value="scope" className="flex-1 min-h-0 overflow-y-auto p-6 m-0 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Card 1: Project & Model */}
                  <Card className="bg-card/60 border-border">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-2">
                        <Target className="h-4 w-4" /> Project & Master Model
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Select target project and turbine tower design
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-foreground flex items-center justify-between">
                          <span>Master Schedule Project</span>
                          <span className="text-[10px] text-muted-foreground">Required</span>
                        </label>
                        <Popover open={isProjectSelectOpen} onOpenChange={setIsProjectSelectOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              type="button"
                              variant="outline"
                              role="combobox"
                              aria-expanded={isProjectSelectOpen}
                              className="w-full h-9 justify-between text-xs bg-background rounded-md border border-border text-foreground px-2.5 font-medium hover:bg-muted/30 focus:ring-1 focus:ring-primary shadow-xs"
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                {selectedProject ? (
                                  <span className="truncate font-semibold text-foreground">
                                    {selectedProject.name}{" "}
                                    <span className="text-muted-foreground font-normal">
                                      ({(() => {
                                        const alloc = getProjectAllocatedTowers(selectedProject.name);
                                        const rem = Math.max(0, (selectedProject.qty || 0) - alloc);
                                        return rem === 0 ? "0 WTG available" : `${rem} of ${selectedProject.qty} WTG available`;
                                      })()} - {selectedProject.installationCountry || selectedProject.country || "EU"})
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">Type or search a Master Schedule project...</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0 ml-2">
                                {newRfqProjectName && (
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setNewRfqProjectName("");
                                    }}
                                    className="p-0.5 hover:bg-muted rounded text-muted-foreground hover:text-foreground cursor-pointer"
                                    title="Clear selection"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                  </span>
                                )}
                                <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
                              </div>
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[490px] p-0 shadow-2xl border-border bg-popover z-[250]" align="start">
                            <div className="p-2.5 border-b border-border bg-muted/20 space-y-2">
                              <div className="relative">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                                <Input
                                  type="text"
                                  placeholder="Type project name or country..."
                                  value={projectSearchQuery}
                                  onChange={(e) => setProjectSearchQuery(e.target.value)}
                                  className="h-8 pl-8 pr-7 text-xs bg-background"
                                  autoFocus
                                />
                                {projectSearchQuery && (
                                  <button
                                    type="button"
                                    onClick={() => setProjectSearchQuery("")}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="flex items-center gap-1 p-1 bg-muted/60 rounded-lg border border-border/50 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => setProjectSelectLifecycleFilter("active")}
                                  className={`flex-1 py-1 px-2 rounded-md font-medium text-center transition-colors ${
                                    projectSelectLifecycleFilter === "active"
                                      ? "bg-blue-600 text-white font-semibold shadow-2xs"
                                      : "text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  Active ({projectSelectLifecycleCounts.active})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setProjectSelectLifecycleFilter("awarded")}
                                  className={`flex-1 py-1 px-2 rounded-md font-medium text-center transition-colors ${
                                    projectSelectLifecycleFilter === "awarded"
                                      ? "bg-emerald-600 text-white font-semibold shadow-2xs"
                                      : "text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  Historical ({projectSelectLifecycleCounts.awarded})
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setProjectSelectLifecycleFilter("all")}
                                  className={`flex-1 py-1 px-2 rounded-md font-medium text-center transition-colors ${
                                    projectSelectLifecycleFilter === "all"
                                      ? "bg-background text-foreground font-semibold shadow-2xs border border-border/50"
                                      : "text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  All ({projectSelectLifecycleCounts.all})
                                </button>
                              </div>

                              <div className="flex items-center justify-between px-1 text-[10.5px] text-muted-foreground">
                                <span>{filteredProjectsForSelect.length} projects found</span>
                                <span>Total in Master Schedule: {projectsDB.length}</span>
                              </div>
                            </div>
                            <div className="max-h-[290px] overflow-y-auto divide-y divide-border/30 p-1">
                              {filteredProjectsForSelect.length === 0 ? (
                                <div className="py-8 text-center text-xs text-muted-foreground">
                                  No project found matching "{projectSearchQuery}"
                                </div>
                              ) : (
                                filteredProjectsForSelect.map((p) => {
                                  const alloc = getProjectAllocatedTowers(p.name);
                                  const remaining = Math.max(0, (p.qty || 0) - alloc);
                                  const isSelected = newRfqProjectName === p.name;
                                  return (
                                    <button
                                      key={p.name}
                                      type="button"
                                      onClick={() => {
                                        setNewRfqProjectName(p.name);
                                        setIsProjectSelectOpen(false);
                                        setProjectSearchQuery("");
                                      }}
                                      className={`w-full text-left px-3 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-3 ${
                                        isSelected
                                          ? "bg-primary/10 text-primary font-bold"
                                          : "hover:bg-muted/50 text-foreground"
                                      }`}
                                    >
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="font-semibold text-[12.5px] truncate">{p.name}</span>
                                          {p.isAwarded || p.capaStatus === "awarded" ? (
                                            <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 shrink-0 font-bold uppercase">
                                              Awarded
                                            </Badge>
                                          ) : (
                                            <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 shrink-0 font-bold uppercase">
                                              Active
                                            </Badge>
                                          )}
                                          {p.installationCountry || p.country ? (
                                            <Badge variant="outline" className="text-[9.5px] px-1 py-0 h-4 bg-background shrink-0">
                                              {p.installationCountry || p.country}
                                            </Badge>
                                          ) : null}
                                        </div>
                                        <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                                          <span className={remaining === 0 ? "text-amber-500 font-medium" : "text-emerald-500 font-medium"}>
                                            {remaining === 0 ? "0 WTG available (Fully Assigned)" : `${remaining} of ${p.qty} WTG available`}
                                          </span>
                                          {p.towerManufacturer && p.towerManufacturer !== "-" && (
                                            <span className="text-muted-foreground/80">· TM: {p.towerManufacturer}</span>
                                          )}
                                        </div>
                                      </div>
                                      {isSelected && (
                                        <Check className="h-4 w-4 text-primary shrink-0" />
                                      )}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </PopoverContent>
                        </Popover>
                      </div>

                      {newRfqProjectName && (
                        <div className="p-2.5 rounded-lg bg-muted/40 border border-border/60 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                              <FileText className="h-3 w-3 text-amber-400" />
                              <span>Turbine Configuration Order (TCO)</span>
                            </span>
                            {projectTco ? (
                              <Badge
                                variant="outline"
                                className={`text-[9px] py-0 px-1.5 font-bold ${
                                  projectTco.status.includes("Verified")
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                    : projectTco.status.includes("Matched")
                                    ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                                    : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                                }`}
                              >
                                {projectTco.status.includes("Verified")
                                  ? "✓ TCO Verified"
                                  : projectTco.status.includes("Matched")
                                  ? "✓ TCO Matched"
                                  : "Gate 1 Draft"}
                              </Badge>
                            ) : (
                              <span className="text-[10px] text-muted-foreground animate-pulse">Checking TCO...</span>
                            )}
                          </div>
                          {projectTco?.tcoFile ? (
                            <div className="font-mono text-[11px] text-primary truncate" title={projectTco.tcoFile}>
                              {projectTco.tcoFile}
                            </div>
                          ) : (
                            <div className="text-[11px] text-muted-foreground italic">
                              Pre-execution pipeline (TCO pending PM issuance)
                            </div>
                          )}
                          {(() => {
                            const editingRfqObj = editingPendingRfqId
                              ? rfqs.find((r) => r.id === editingPendingRfqId)
                              : null;
                            const isFrozenEdit = Boolean(editingRfqObj?.isSnapshotFrozen);
                            const drawingScopeKey = editingPendingRfqId
                              ? `rfq:${editingPendingRfqId}`
                              : `project:${newRfqProjectName}`;
                            const refreshedSnap =
                              !isFrozenEdit && liveDrawingSnapshotOverride?.scopeKey === drawingScopeKey
                                ? liveDrawingSnapshotOverride.snapshot
                                : null;
                            const activeDrawingSnap = isFrozenEdit
                              ? editingRfqObj?.drawingSnapshot ?? selectedProject?.drawingSnapshot ?? null
                              : refreshedSnap ?? editingRfqObj?.drawingSnapshot ?? selectedProject?.drawingSnapshot ?? null;
                            const matchedModelDrw = newRfqModel
                              ? lookupDrawingInSnapshot(activeDrawingSnap, newRfqModel)
                              : activeDrawingSnap?.models?.[0] ?? null;
                            const modelsToRefresh = Array.from(
                              new Set(
                                [
                                  ...availableModelsForProject.map((m) =>
                                    typeof m === "string" ? m : m.model
                                  ),
                                  ...(newRfqModel ? [newRfqModel] : []),
                                ]
                                  .map((m) => m.trim())
                                  .filter(Boolean)
                              )
                            );
                            const handleRefreshDrawingClick = async () => {
                              if (isFrozenEdit || isRefreshingDrawing || modelsToRefresh.length === 0) return;
                              setIsRefreshingDrawing(true);
                              try {
                                const res = await retrieveLatestRfqDrawings({
                                  data: {
                                    modelNames: modelsToRefresh,
                                    rfqId: editingPendingRfqId || null,
                                  },
                                });
                                if (res.isFrozen) {
                                  toast.info("This RFQ is already dispatched; its drawing baseline is locked.");
                                  return;
                                }
                                setLiveDrawingSnapshotOverride({
                                  scopeKey: drawingScopeKey,
                                  snapshot: res.snapshot,
                                });
                                if (editingPendingRfqId && res.snapshot) {
                                  setRfqs((prev) =>
                                    prev.map((r) =>
                                      r.id === editingPendingRfqId
                                        ? { ...r, drawingSnapshot: res.snapshot }
                                        : r
                                    )
                                  );
                                }
                                if (res.snapshot && res.snapshot.models.length > 0) {
                                  toast.success("Latest applicable drawings retrieved from Tower Catalog.");
                                } else {
                                  toast.info("No drawing found in Tower Catalog for this tower model.");
                                }
                              } catch (err) {
                                console.error("Failed to retrieve latest drawings:", err);
                                toast.error("Could not refresh drawing data from Tower Catalog.");
                              } finally {
                                setIsRefreshingDrawing(false);
                              }
                            };
                            const primaryLabel = matchedModelDrw
                              ? formatDrawingEntryLabel(matchedModelDrw)
                              : null;
                            const showSeparateFileLine = Boolean(
                              matchedModelDrw?.sourceFile &&
                                matchedModelDrw.sourceFile.trim() &&
                                matchedModelDrw.sourceFile.trim() !== primaryLabel
                            );
                            return (
                              <div className="pt-1.5 mt-1.5 border-t border-border/50 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground flex items-center gap-1.5">
                                    <FileText className="h-3 w-3 text-[#0D3A6B] dark:text-blue-400" />
                                    <span>Engineering Drawing</span>
                                  </span>
                                  {isFrozenEdit ? (
                                    <Badge
                                      variant="outline"
                                      className="text-[9px] py-0 px-1.5 h-4 font-mono gap-1 bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30"
                                    >
                                      <Lock className="h-2.5 w-2.5" />
                                      Frozen
                                    </Badge>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={handleRefreshDrawingClick}
                                      disabled={isRefreshingDrawing || modelsToRefresh.length === 0}
                                      className="inline-flex items-center gap-1 text-[10px] font-medium text-[#0D3A6B] dark:text-blue-300 hover:underline disabled:opacity-50"
                                      title="Retrieve latest applicable drawing from Tower Catalog"
                                    >
                                      <RefreshCw
                                        className={`h-2.5 w-2.5 ${isRefreshingDrawing ? "animate-spin" : ""}`}
                                      />
                                      <span>{isRefreshingDrawing ? "Refreshing..." : "Refresh"}</span>
                                    </button>
                                  )}
                                </div>
                                {matchedModelDrw ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-mono text-[11px] font-semibold text-[#0D3A6B] dark:text-blue-300 break-all">
                                        {primaryLabel}
                                      </span>
                                      {matchedModelDrw.statusLabel && (
                                        <Badge variant="outline" className="text-[9px] py-0 px-1 h-4 font-mono">
                                          {matchedModelDrw.statusLabel}
                                        </Badge>
                                      )}
                                      {matchedModelDrw.documentDate && (
                                        <span className="text-[10px] font-mono text-muted-foreground">
                                          ({matchedModelDrw.documentDate})
                                        </span>
                                      )}
                                    </div>
                                    {showSeparateFileLine && (
                                      <div className="text-[10.5px] font-mono text-muted-foreground break-all">
                                        <span className="font-sans font-semibold text-foreground/75 mr-1">File:</span>
                                        {matchedModelDrw.sourceFile}
                                      </div>
                                    )}
                                    {matchedModelDrw.anchorCageDrawing && (
                                      <div className="text-[10.5px] font-mono text-muted-foreground">
                                        <span className="font-sans font-semibold text-foreground/75 mr-1">Anchor Cage:</span>
                                        {matchedModelDrw.anchorCageDrawing}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-muted-foreground italic">
                                    No drawing linked in Tower Catalog for this model
                                  </div>
                                )}
                                {isFrozenEdit && (
                                  <p className="text-[10.5px] text-amber-700 dark:text-amber-300 pt-0.5">
                                    TCO &amp; Drawing are locked on dispatched RFQs. To quote a newer revision, create a new RFQ.
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}

                      {newRfqProjectName && (
                        <div className="space-y-1.5">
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
                            className="w-full h-9 text-xs bg-background rounded-md border border-border text-foreground px-2.5 focus:ring-1 focus:ring-primary shadow-xs font-mono font-medium"
                          >
                            {availableModelsForProject.map((tm) => (
                              <option key={tm.model} value={tm.model}>
                                {tm.model} ({tm.count} units)
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {selectedProject && (
                        <div className="space-y-3 pt-1">
                          <div className="p-3 rounded-lg bg-muted/30 border border-border/60 text-xs space-y-1.5">
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Installation Country:</span>
                              <span className="font-semibold text-foreground">{selectedProject.installationCountry || selectedProject.country || "Spain"}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Total Wind Farm WTGs:</span>
                              <span className="font-mono font-bold text-foreground">{selectedProject.qty} WTGs</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Card 2: Lot Quantity & Over-Allocation Engine */}
                  <Card className="bg-card/60 border-border">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-2">
                        <SlidersHorizontal className="h-4 w-4" /> Lot Quantity & Delivery Scope
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Configure batch quoting, project capacity limits, and lot delivery instructions
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {newRfqProjectName ? (
                        <>
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <label className="font-semibold text-foreground">
                                Quantity to Quote (Towers)
                              </label>
                              <span className="text-[10px] font-mono">
                                {currentModelMaxQty > 0 ? (
                                  <span className="text-muted-foreground">
                                    Max available: <strong className="text-foreground">{currentModelMaxQty}</strong> of {projectTotalDemand} WTG
                                  </span>
                                ) : (
                                  <span className="text-amber-400 font-bold">
                                    0 Available (Project 100% Allocated)
                                  </span>
                                )}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Input
                                type="number"
                                min={currentModelMaxQty > 0 ? 1 : 0}
                                max={currentModelMaxQty}
                                disabled={currentModelMaxQty === 0}
                                value={newRfqQty}
                                onChange={(e) => {
                                  let val = parseInt(e.target.value);
                                  if (isNaN(val)) val = 1;
                                  if (val > currentModelMaxQty) val = currentModelMaxQty;
                                  if (val < 1 && currentModelMaxQty > 0) val = 1;
                                  handleQtyChange(val);
                                }}
                                onBlur={(e) => {
                                  let val = parseInt(e.target.value);
                                  if (isNaN(val) || val < 1) val = currentModelMaxQty > 0 ? 1 : 0;
                                  if (val > currentModelMaxQty) val = currentModelMaxQty;
                                  handleQtyChange(val);
                                }}
                                className={`h-9 text-xs font-mono font-bold ${
                                  currentModelMaxQty === 0 ? "opacity-60 bg-muted cursor-not-allowed" : ""
                                }`}
                                required
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={currentModelMaxQty === 0}
                                onClick={() => handleQtyChange(currentModelMaxQty)}
                                className="h-9 px-2.5 text-xs text-primary shrink-0 font-medium"
                              >
                                Full Lot ({currentModelMaxQty})
                              </Button>
                            </div>
                            {currentModelMaxQty > 0 ? (
                              <p className="text-[10px] text-muted-foreground">
                                Strict limit: You cannot quote more than the {currentModelMaxQty} remaining available towers for this project.
                              </p>
                            ) : (
                              <p className="text-[10px] text-amber-400 font-medium">
                                This project has no remaining towers available to quote.
                              </p>
                            )}
                          </div>

                          {/* LIVE ALLOCATION & REMAINING TRACKING */}
                          {(() => {
                            const combinedWtg = projectAlreadyAllocated + newRfqQty;
                            const allocationPct = projectTotalDemand > 0 ? Math.min(100, Math.round((combinedWtg / projectTotalDemand) * 100)) : 0;
                            const remainingAfterThisLot = Math.max(0, projectRemainingAvailable - newRfqQty);

                            return (
                              <div className="space-y-2.5 pt-2 border-t border-border/60">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="text-muted-foreground">Allocation Commitment:</span>
                                  <span className="font-mono font-bold text-foreground">
                                    {combinedWtg} / {projectTotalDemand} WTG ({allocationPct}%)
                                  </span>
                                </div>
                                <div className="w-full bg-muted/60 h-2 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full transition-all duration-300 ${
                                      combinedWtg === projectTotalDemand
                                        ? "bg-emerald-500"
                                        : "bg-primary"
                                    }`}
                                    style={{ width: `${allocationPct}%` }}
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                                  <div className="p-2 rounded bg-muted/30 border border-border/40">
                                    <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Previously Allocated</span>
                                    <strong className="font-mono text-foreground">{projectAlreadyAllocated} WTG</strong>
                                  </div>
                                  <div className="p-2 rounded bg-muted/30 border border-border/40">
                                    <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Remaining After Lot</span>
                                    <strong className={`font-mono ${remainingAfterThisLot > 0 ? "text-emerald-400" : "text-muted-foreground"}`}>
                                      {remainingAfterThisLot} WTG
                                    </strong>
                                  </div>
                                </div>

                                {currentModelMaxQty === 0 && (
                                  <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-start gap-2 text-xs">
                                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                                    <div className="space-y-0.5">
                                      <div className="font-bold text-amber-400">Project 100% Allocated</div>
                                      <p className="text-[11px] text-amber-200/80 leading-relaxed">
                                        All {projectTotalDemand} WTGs of this project have already been assigned to RFQs. No additional towers can be quoted.
                                      </p>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* Lot Specifications & Special Instructions */}
                          <div className="space-y-1.5 pt-1 border-t border-border/40">
                            <label className="text-[11px] font-semibold text-foreground flex items-center gap-1.5">
                              <FileText className="h-3.5 w-3.5 text-primary" />
                              <span>Lot Specifications & Special Instructions</span>
                            </label>
                            <Input
                              placeholder="e.g. Batch 1 of 2 (first 10 towers), deliver by Q3 2026..."
                              value={newRfqPartialNotes}
                              onChange={(e) => setNewRfqPartialNotes(e.target.value)}
                              className="h-8 text-xs bg-background"
                            />
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground italic py-6 text-center">
                          Select a project first to initialize quantity controls.
                        </p>
                      )}
                    </CardContent>
                  </Card>

                  </div>
              </TabsContent>

              {/* TAB 2: TOWER MANUFACTURER DISPATCH / ORIGIN FACTORIES FOR TOWER LOG */}
              <TabsContent value="manufacturers" className="flex-1 min-h-0 overflow-y-auto p-6 m-0 space-y-4">
                {isLogisticsOnlyMode(rfqDispatchMode) && (
                  <div className="rounded-xl border border-[#0D3A6B]/30 bg-[#0D3A6B]/5 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Truck className="h-4.5 w-4.5 text-[#0D3A6B] dark:text-blue-400 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-foreground">
                          TOWER LOG Mode — Select Origin Factories for Transport Quoting Only
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Select the Tower Manufacturers whose factory locations you want the Logistics team to price. <strong>No RFQ or email will be sent to these Tower Manufacturers.</strong>
                        </p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground block">
                        Notes for Logistics Team (optional)
                      </label>
                      <textarea
                        value={logisticsRequestNotes}
                        onChange={(e) => setLogisticsRequestNotes(e.target.value)}
                        placeholder="e.g. Target POD, urgency, special vessel/road constraints, or Incoterm assumption..."
                        className="w-full min-h-[64px] rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      />
                    </div>
                  </div>
                )}
                {(() => {
                  const projectCountry = selectedProject?.installationCountry || selectedProject?.country || (selectedProject as any)?.location || "Spain";
                  const projectRegion = getProjectRegion(projectCountry);

                  // 1. Optional region and text filtering (defaults to ALL regions; prioritizes project region first)
                  const activeMfrs = manufacturers.filter((m) => m.active);
                  const regionCounts = {
                    ALL: activeMfrs.length,
                    Europe: activeMfrs.filter((m) => (m.region || getProjectRegion(m.country || "Spain")) === "Europe").length,
                    APAC: activeMfrs.filter((m) => (m.region || getProjectRegion(m.country || "Spain")) === "APAC").length,
                    Americas: activeMfrs.filter((m) => (m.region || getProjectRegion(m.country || "Spain")) === "Americas").length,
                  };
                  const regionalMfrs = activeMfrs
                    .filter((m) => {
                      const mfrRegion = m.region || getProjectRegion(m.country || "Spain");
                      if (manuRegionFilter !== "ALL" && mfrRegion !== manuRegionFilter) return false;
                      if (manuSearchTerm.trim()) {
                        const term = manuSearchTerm.toLowerCase();
                        const matchName = m.name?.toLowerCase().includes(term);
                        const matchCountry = m.country?.toLowerCase().includes(term);
                        const matchRegion = mfrRegion.toLowerCase().includes(term);
                        if (!matchName && !matchCountry && !matchRegion) return false;
                      }
                      return true;
                    })
                    .sort((a, b) => {
                      const regA = a.region || getProjectRegion(a.country || "Spain");
                      const regB = b.region || getProjectRegion(b.country || "Spain");
                      const aIsProj = regA === projectRegion ? 0 : 1;
                      const bIsProj = regB === projectRegion ? 0 : 1;
                      if (aIsProj !== bIsProj) return aIsProj - bIsProj;
                      if (regA !== regB) return regA.localeCompare(regB);
                      return a.name.localeCompare(b.name);
                    });

                  // Helper function to resolve dynamic monthly capacity in WTGs
                  const getManufacturerCapacityWtg = (mfr: Manufacturer): number => {
                    const mfrCap = (capabilities || []).find(
                      (c) =>
                        c.manufacturerId?.toLowerCase().trim() === mfr.id.toLowerCase().trim() ||
                        mfr.name.toLowerCase().includes(c.manufacturerId?.toLowerCase().trim() || "___") ||
                        (c.manufacturerId && mfr.name.toLowerCase().includes(c.manufacturerId.toLowerCase()))
                    );
                    if (mfrCap?.totalSections) {
                      return Math.max(1, Math.round(mfrCap.totalSections / 48));
                    }
                    return 12;
                  };

                  // 2. Filtered manufacturers
                  const filteredMfrs = regionalMfrs;

                  const isAllSelected = filteredMfrs.length > 0 && filteredMfrs.every((m) => newRfqManufacturers.includes(m.name));

                  return (
                    <div className="space-y-4">
                      {/* HEADER CONTROLS BAR */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-border pb-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-sm font-bold text-foreground">
                              Qualified Tower Manufacturers
                            </h3>
                            <Badge variant="secondary" className="font-mono text-[10px] bg-primary/10 text-primary border border-primary/20">
                              {newRfqManufacturers.length} Selected for RFQ
                            </Badge>
                          </div>
                        </div>

                        {/* REGIONAL FILTER PILLS & VIEW TOGGLE */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="inline-flex items-center rounded-lg bg-muted/60 p-0.5 border border-border text-[11px]">
                            {(["ALL", "Europe", "APAC", "Americas"] as const).map((reg) => (
                              <button
                                key={reg}
                                type="button"
                                onClick={() => setManuRegionFilter(reg)}
                                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                                  manuRegionFilter === reg
                                    ? "bg-primary text-primary-foreground shadow-2xs"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {reg === "ALL" ? `All (${regionCounts.ALL})` : `${reg} (${regionCounts[reg]})`}
                              </button>
                            ))}
                          </div>

                          {/* Search Input */}
                          <div className="relative w-48">
                            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <Input
                              type="text"
                              placeholder="Search fabricator / plant..."
                              value={manuSearchTerm}
                              onChange={(e) => setManuSearchTerm(e.target.value)}
                              className="h-8 pl-8 pr-2 text-xs bg-background"
                            />
                          </div>

                          {/* Quick Select Buttons */}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              if (isAllSelected) {
                                const filteredNames = new Set(filteredMfrs.map((m) => m.name));
                                const remaining = newRfqManufacturers.filter((name) => !filteredNames.has(name));
                                setNewRfqManufacturers(remaining);
                                setContractsByManufacturer((cPrev) => {
                                  const updated = { ...cPrev };
                                  filteredNames.forEach((n) => delete updated[n]);
                                  return updated;
                                });
                                const nextActive = remaining[0] || "";
                                setActiveContractTm(nextActive);
                                if (nextActive) applyContractsForManufacturer(nextActive);
                              } else {
                                const combined = Array.from(new Set([...newRfqManufacturers, ...filteredMfrs.map((m) => m.name)]));
                                setNewRfqManufacturers(combined);
                                setContractsByManufacturer((cPrev) => {
                                  const updated = { ...cPrev };
                                  combined.forEach((mName) => {
                                    if (!updated[mName]) {
                                      updated[mName] = resolveContractsForManufacturer(mName);
                                    }
                                  });
                                  return updated;
                                });
                                const nextActive = activeContractTm && combined.includes(activeContractTm) ? activeContractTm : combined[0];
                                setActiveContractTm(nextActive);
                                if (nextActive) applyContractsForManufacturer(nextActive);
                              }
                            }}
                            className={`h-8 text-xs font-semibold ${
                              isAllSelected 
                                ? "border-amber-500/30 text-amber-400 hover:bg-amber-500/10" 
                                : "border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
                            }`}
                          >
                            {isAllSelected ? "Deselect All" : `✓ Select All Qualified (${filteredMfrs.length})`}
                          </Button>

                          {newRfqManufacturers.length > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setNewRfqManufacturers([])}
                              className="h-8 text-xs text-muted-foreground hover:text-foreground"
                            >
                              Clear
                            </Button>
                          )}

                          {/* View Mode Toggle: Cards vs Table */}
                          <div className="flex bg-muted/60 p-0.5 rounded-lg border border-border">
                            <button
                              type="button"
                              title="Modern Cards View"
                              onClick={() => setManuViewMode("cards")}
                              className={`p-1.5 rounded-md transition-colors ${
                                manuViewMode === "cards"
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <LayoutGrid className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Compact Table Matrix View"
                              onClick={() => setManuViewMode("table")}
                              className={`p-1.5 rounded-md transition-colors ${
                                manuViewMode === "table"
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground"
                              }`}
                            >
                              <List className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>


                      {/* PROJECT TARGET CALLOUT */}
                      <div className="p-3 rounded-xl bg-muted/30 border border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-bold">
                            <Factory className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="text-muted-foreground text-[11px] block">Target Project Installation Site:</span>
                            <span className="font-bold text-foreground text-sm flex items-center gap-1.5">
                              {selectedProject?.name || "Selected Project"} · {projectCountry}
                              <Badge variant="outline" className="text-[10px] ml-1 bg-background font-mono font-semibold">
                                Region: {projectRegion}
                              </Badge>
                            </span>
                          </div>
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-4">
                          <span>Qualified Fabricators Shown: <strong className="text-foreground font-mono">{filteredMfrs.length}</strong></span>
                          <span>Allocated to RFQ: <strong className="text-emerald-400 font-mono">{newRfqManufacturers.length}</strong></span>
                        </div>
                      </div>

                      {/* VIEW 1: ENHANCED PRO CARDS */}
                      {manuViewMode === "cards" && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {filteredMfrs.map((m) => {
                            const isSelected = newRfqManufacturers.includes(m.name);
                            const initials = m.name
                              .split(" ")
                              .map((w) => w[0])
                              .filter(Boolean)
                              .slice(0, 2)
                              .join("")
                              .toUpperCase();

                            return (
                              <div
                                key={m.id}
                                onClick={() => handleToggleManufacturer(m.name)}
                                className={`rounded-xl border p-4 transition-all cursor-pointer flex flex-col justify-between space-y-3.5 relative overflow-hidden select-none ${
                                  isSelected
                                    ? "bg-primary/10 border-primary ring-1 ring-primary/40 shadow-sm"
                                    : "bg-card/70 border-border hover:border-primary/50 hover:bg-muted/30 shadow-xs"
                                }`}
                              >
                                {/* Top Strip: Avatar + Title + Checkbox */}
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center gap-3">
                                    <div
                                      className={`h-10 w-10 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                                        isSelected
                                          ? "bg-primary text-primary-foreground shadow-xs"
                                          : "bg-muted text-foreground border border-border"
                                      }`}
                                    >
                                      {initials}
                                    </div>
                                    <div>
                                      <h4 className="font-bold text-sm text-foreground leading-tight flex items-center gap-1.5">
                                        <span>{m.name}</span>
                                      </h4>
                                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                        <span>{getCountryFlag(m.country)} {m.country}</span>
                                        <span>·</span>
                                        <Badge variant="outline" className="text-[9px] px-1 py-0 bg-background/80 font-mono text-primary border-primary/20">
                                          {m.region || getProjectRegion(m.country || "Spain")}
                                        </Badge>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <div
                                      className={`h-5 w-5 rounded-md border flex items-center justify-center transition-all ${
                                        isSelected
                                          ? "bg-primary border-primary text-primary-foreground shadow-xs"
                                          : "border-border/80 bg-background"
                                      }`}
                                    >
                                      {isSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                                    </div>
                                  </div>
                                </div>

                                {/* Remaining Capacity */}
                                {(() => {
                                  const monthlyCap = getManufacturerCapacityWtg(m);
                                  const committedWtg = rfqs
                                    .filter((r) => r.manufacturer.toLowerCase().trim() === m.name.toLowerCase().trim() && r.status !== "Rechazado")
                                    .reduce((sum, r) => sum + (r.qty || 0), 0);
                                  const remainingWtg = Math.max(0, monthlyCap - committedWtg);
                                  const percentAvailable = Math.round((remainingWtg / monthlyCap) * 100);

                                  return (
                                    <>
                                      <div className="space-y-1.5 pt-2 border-t border-border/50 text-xs">
                                        <div className="flex items-center justify-between text-[11px]">
                                          <span className="text-muted-foreground font-medium">Remaining Capacity:</span>
                                          <span className="font-mono font-bold text-foreground">
                                            {remainingWtg} WTGs / mo
                                          </span>
                                        </div>
                                        <div className="w-full bg-muted/60 h-1.5 rounded-full overflow-hidden">
                                          <div
                                            className={`h-full rounded-full transition-all ${
                                              percentAvailable < 30 ? "bg-amber-500" : "bg-primary"
                                            }`}
                                            style={{ width: `${Math.min(100, Math.max(5, percentAvailable))}%` }}
                                          />
                                        </div>
                                      </div>

                                      {/* Selection Footer Status */}
                                      <div className="pt-2 border-t border-border/40 flex items-center justify-between text-[11px]">
                                        <span className="text-[10px] text-muted-foreground">
                                          {isSelected ? "Selected for RFQ" : "Available for RFQ"}
                                        </span>
                                        <span className={`text-[10px] font-semibold ${isSelected ? "text-primary font-bold" : "text-muted-foreground"}`}>
                                          {isSelected ? "✓ Active for Dispatch" : "Click to select"}
                                        </span>
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* VIEW 2: HIGH-DENSITY ENTERPRISE TABLE MATRIX */}
                      {manuViewMode === "table" && (
                        <div className="border border-border rounded-xl overflow-hidden bg-card/60 shadow-xs">
                          <Table>
                            <TableHeader className="bg-muted/50">
                              <TableRow className="h-9">
                                <TableHead className="w-12 text-center"></TableHead>
                                <TableHead className="text-xs font-semibold">Fabricator</TableHead>
                                <TableHead className="text-xs font-semibold">Country / Region</TableHead>
                                <TableHead className="text-xs font-semibold text-center w-36">Remaining Capacity</TableHead>
                                <TableHead className="text-xs font-semibold text-center w-28">Status</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {filteredMfrs.map((m) => {
                                const isSelected = newRfqManufacturers.includes(m.name);
                                return (
                                  <TableRow
                                    key={m.id}
                                    onClick={() => handleToggleManufacturer(m.name)}
                                    className={`cursor-pointer transition-colors ${
                                      isSelected ? "bg-primary/10 hover:bg-primary/15" : "hover:bg-muted/30"
                                    }`}
                                  >
                                    <TableCell className="text-center p-2">
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => {}}
                                        className="rounded border-border text-primary focus:ring-primary h-4 w-4 pointer-events-none"
                                      />
                                    </TableCell>
                                    <TableCell className="py-2.5">
                                      <div className="font-bold text-xs text-foreground">{m.name}</div>
                                    </TableCell>
                                    <TableCell className="py-2.5 text-xs">
                                      <div className="font-medium text-foreground">{getCountryFlag(m.country)} {m.country}</div>
                                      <div className="text-[10px] text-muted-foreground font-mono">{m.region || getProjectRegion(m.country || "Spain")}</div>
                                    </TableCell>
                                    <TableCell className="py-2.5 text-center font-mono font-bold text-xs">
                                      {(() => {
                                        const monthlyCap = getManufacturerCapacityWtg(m);
                                        const committedWtg = rfqs
                                          .filter((r) => r.manufacturer.toLowerCase().trim() === m.name.toLowerCase().trim() && r.status !== "Rechazado")
                                          .reduce((sum, r) => sum + (r.qty || 0), 0);
                                        const remainingWtg = Math.max(0, monthlyCap - committedWtg);
                                        return (
                                          <div>{remainingWtg} WTGs / mo</div>
                                        );
                                      })()}
                                    </TableCell>
                                    <TableCell className="text-center py-2.5">
                                      <Badge
                                        variant="outline"
                                        className={`text-[10px] ${
                                          isSelected
                                            ? "bg-primary text-primary-foreground border-primary font-bold"
                                            : "bg-muted/50 text-muted-foreground"
                                        }`}
                                      >
                                        {isSelected ? "Selected" : "Available"}
                                      </Badge>
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </TabsContent>

              {/* TAB 3: DIRECT BUY BOM & REFERENCE CONTRACTS */}
              <TabsContent value="contracts" className="flex-1 min-h-0 overflow-y-auto p-6 m-0 space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Pre-Allocated Supply Chain Contracts (Direct Buy)
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Nordex supplies these components directly to the tower fabricator. Override locked contracts only when operational exceptions arise (logged to audit).
                  </p>
                </div>

                {newRfqProjectName &&
                  (missingDirectBuyGaps.length > 0 ||
                    Boolean(selectedProjectTowerLogStatus?.needsLogisticsUpdate)) && (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-2 flex-wrap">
                            <span>
                              {missingDirectBuyGaps.length > 0
                                ? "Missing Direct Buy / Logistics Updates Detected"
                                : "TOWER LOG Cost Update Pending"}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[10px] py-0 px-1.5 h-4.5 bg-background/80 text-amber-900 dark:text-amber-200 border-amber-500/40 font-mono"
                            >
                              Non-Blocking
                            </Badge>
                            {directBuyNotifiedForKey === directBuyAlertKey && missingDirectBuyGaps.length > 0 && (
                              <Badge
                                variant="outline"
                                className="text-[10px] py-0 px-1.5 h-4.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 font-semibold"
                              >
                                ✓ Notified In-App
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-amber-900/85 dark:text-amber-200/85 mt-0.5">
                            {missingDirectBuyGaps.length > 0 ? (
                              <>
                                Direct prices for Master Schedule tower{" "}
                                <span className="font-mono font-semibold">{newRfqModel}</span> are incomplete.
                                Urgent RFQs remain unblocked — saving or creating this RFQ will automatically
                                notify the responsible Direct Buy stakeholders in-app.
                              </>
                            ) : (
                              selectedProjectTowerLogStatus?.updateStatusReason ||
                              "TOWER LOG transport costs have not been updated yet for this project."
                            )}
                          </p>
                        </div>
                      </div>

                      {missingDirectBuyGaps.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="inline-flex items-center rounded-md border border-amber-500/40 bg-background p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setDirectBuySlaDays(1)}
                            className={`px-2 py-1 rounded font-medium transition-colors ${
                              directBuySlaDays === 1
                                ? "bg-rose-600 text-white font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                            title="Urgent project timeline: 1 business day"
                          >
                            1d (Urgent)
                          </button>
                          <button
                            type="button"
                            onClick={() => setDirectBuySlaDays(2)}
                            className={`px-2 py-1 rounded font-medium transition-colors ${
                              directBuySlaDays === 2
                                ? "bg-[#0D3A6B] text-white font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                            title="Standard project timeline: 2 business days"
                          >
                            2d (Standard)
                          </button>
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isNotifyingDirectBuy}
                          onClick={() => void triggerDirectBuyMissingPriceAlert(editingPendingRfqId || activeDraftId || null, false)}
                          className="h-7 px-2.5 text-[11px] bg-background border-amber-500/50 text-amber-950 dark:text-amber-200 hover:bg-amber-500/15 font-semibold gap-1.5"
                        >
                          <Send className="h-3 w-3" />
                          {isNotifyingDirectBuy ? "Notifying..." : "Notify Direct Buy Now"}
                        </Button>
                      </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {missingDirectBuyGaps.map((gap) => (
                        <div
                          key={gap.moduleType}
                          className="rounded-lg border border-amber-500/25 bg-background/85 px-3 py-2 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">{gap.moduleLabel}</span>
                            <Badge variant="outline" className="text-[9.5px] font-mono uppercase">
                              Owner: {gap.targetRoleId}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {gap.missingItems.join(", ")}
                          </div>
                        </div>
                      ))}

                      {selectedProjectTowerLogStatus && (
                        <div
                          className={`rounded-lg border px-3 py-2 space-y-1.5 ${
                            selectedProjectTowerLogStatus.needsLogisticsUpdate
                              ? "border-amber-500/35 bg-background/85"
                              : "border-emerald-500/30 bg-emerald-500/5"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground flex items-center gap-1.5">
                              <Truck className="h-3.5 w-3.5 text-[#0D3A6B] dark:text-blue-400" />
                              Tower Logistics (TOWER LOG)
                            </span>
                            <Badge
                              variant="outline"
                              className={`text-[9.5px] font-mono uppercase ${
                                selectedProjectTowerLogStatus.needsLogisticsUpdate
                                  ? "border-amber-500/40 text-amber-800 dark:text-amber-300"
                                  : "border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                              }`}
                            >
                              {selectedProjectTowerLogStatus.isScopeChanged
                                ? "WTG Changed"
                                : selectedProjectTowerLogStatus.state === "not_requested"
                                ? "Not Updated"
                                : selectedProjectTowerLogStatus.state === "pending"
                                ? "Pending"
                                : "Updated"}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {selectedProjectTowerLogStatus.needsLogisticsUpdate
                              ? selectedProjectTowerLogStatus.updateStatusReason
                              : `Updated${
                                  formatTowerLogDateDmy(selectedProjectTowerLogStatus.lastUpdatedAt)
                                    ? ` on ${formatTowerLogDateDmy(selectedProjectTowerLogStatus.lastUpdatedAt)}`
                                    : ""
                                } (${selectedProjectTowerLogStatus.quotedOriginCount}/${selectedProjectTowerLogStatus.totalOriginCount} origins quoted).`}
                          </div>
                          {selectedProjectTowerLogStatus.needsLogisticsUpdate && (
                            <div className="flex items-center gap-2 pt-0.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setRfqDispatchMode("logistics_only");
                                  setRfqModalTab("manufacturers");
                                }}
                                className="h-6 px-2 text-[10.5px] border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10 gap-1"
                              >
                                <Truck className="h-3 w-3" />
                                Request TOWER LOG Now
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  window.open(
                                    `/portal/logistics?project=${encodeURIComponent(newRfqProjectName)}`,
                                    "_blank",
                                    "noopener,noreferrer"
                                  )
                                }
                                className="h-6 px-2 text-[10.5px] text-muted-foreground hover:text-foreground gap-1"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Portal
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* PER-MANUFACTURER CONTRACT SELECTOR & SOW TOOLBAR */}
                {newRfqManufacturers.length > 0 ? (
                  <div className="rounded-xl border border-border bg-card/80 p-4 space-y-3 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                          <Factory className="h-4 w-4 text-primary" />
                          Contract Allocation by Manufacturer ({newRfqManufacturers.length} {newRfqManufacturers.length === 1 ? "option" : "options"})
                        </span>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Select a manufacturer to view or customize contracts. You can generate contract variants to evaluate alternative plate or flange supply agreements with the same fabricator.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleAddVariant(activeContractTm || newRfqManufacturers[0])}
                          className="h-7 text-xs border-purple-500/40 text-purple-600 dark:text-purple-400 bg-purple-500/10 hover:bg-purple-500/20 gap-1.5 font-medium"
                          title="Create a contract variant (Alternative scenario) for this fabricator without duplicating master data"
                        >
                          <Plus className="h-3 w-3" />
                          Add Variant
                        </Button>
                      </div>
                    </div>

                    {/* MANUFACTURER PILLS */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
                      {newRfqManufacturers.map((mName) => {
                        const isVariant = mName.includes(" [Var.");
                        const baseManu = isVariant ? mName.split(" [Var.")[0] : mName;
                        const mConfig = contractsByManufacturer[mName] || resolveContractsForManufacturer(baseManu);
                        const isActive = (activeContractTm || newRfqManufacturers[0]) === mName;
                        const varSuffix = isVariant ? mName.match(/\[Var\.\s*([^\]]+)\]/)?.[1] || "B" : null;
                        return (
                          <div
                            key={mName}
                            className={`rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                              isActive
                                ? isVariant
                                  ? "bg-purple-600 text-white shadow-sm font-bold ring-2 ring-purple-400/50 scale-[1.02]"
                                  : "bg-primary text-primary-foreground shadow-sm font-bold ring-2 ring-primary/40 scale-[1.02]"
                                : isVariant
                                ? "bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30 hover:bg-purple-500/25"
                                : "bg-muted/70 hover:bg-muted text-foreground border border-border/80"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setActiveContractTm(mName);
                                applyContractsForManufacturer(mName, mConfig);
                              }}
                              className="px-3 py-1.5 flex items-center gap-1.5"
                            >
                              <Factory className={`h-3 w-3 ${isActive ? "text-white" : isVariant ? "text-purple-500" : "text-primary"}`} />
                              <span>{baseManu}</span>
                              {isVariant ? (
                                <Badge variant="outline" className={`text-[9.5px] px-1 py-0 font-mono font-bold ${isActive ? "bg-white/20 text-white border-transparent" : "bg-purple-500/20 text-purple-600 dark:text-purple-300 border-purple-500/30"}`}>
                                  Var. {varSuffix}
                                </Badge>
                              ) : mConfig?.isSowCompliant ? (
                                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isActive ? "bg-white/20 text-white font-bold" : "bg-emerald-500/15 text-emerald-400"}`}>
                                  ✓ SOW
                                </span>
                              ) : (
                                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isActive ? "bg-white/20 text-white font-bold" : "bg-amber-500/15 text-amber-400"}`}>
                                  Manual
                                </span>
                              )}
                            </button>
                            {isVariant && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveVariant(mName);
                                }}
                                className={`mr-2 h-4 w-4 rounded-full flex items-center justify-center text-xs transition-colors ${
                                  isActive
                                    ? "hover:bg-white/30 text-white"
                                    : "hover:bg-rose-500/20 text-muted-foreground hover:text-rose-500"
                                }`}
                                title="Delete this variant"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* CURRENT ACTIVE FABRICATOR INDICATOR */}
                    {(() => {
                      const curKey = activeContractTm || newRfqManufacturers[0] || "";
                      const isCurVariant = curKey.includes(" [Var.");
                      const curBaseName = isCurVariant ? curKey.split(" [Var.")[0] : curKey;
                      const curConfig = contractsByManufacturer[curKey] || resolveContractsForManufacturer(curBaseName);
                      return (
                        <div className={`px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
                          isCurVariant
                            ? "bg-purple-500/10 border-purple-500/25"
                            : "bg-primary/10 border-primary/20"
                        }`}>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] text-muted-foreground">Configuring contracts for:</span>
                            <strong className="text-foreground font-bold">{curBaseName}</strong>
                            {isCurVariant ? (
                              <Badge className="text-[10px] font-mono bg-purple-500/20 text-purple-600 dark:text-purple-300 border-purple-500/40">
                                Alternative Scenario
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] font-mono bg-background text-primary border-primary/30">
                                {curConfig?.isSowCompliant
                                  ? "Automatic SOW Rules (Base)"
                                  : "Custom Adjustment (Base)"}
                              </Badge>
                            )}
                            {isCurVariant && (
                              <div className="flex items-center gap-1.5 ml-2">
                                <span className="text-[10px] text-muted-foreground">Scenario Label:</span>
                                <input
                                  type="text"
                                  value={curConfig?.variantLabel || ""}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setContractsByManufacturer((prev) => ({
                                      ...prev,
                                      [curKey]: {
                                        ...curConfig,
                                        variantLabel: val,
                                      },
                                    }));
                                  }}
                                  placeholder="e.g. Variant B (Dillinger Steel)"
                                  className="h-6 w-52 text-xs bg-background border border-purple-500/30 rounded px-2 font-medium text-foreground focus:ring-1 focus:ring-purple-500"
                                />
                              </div>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground italic">
                            {isCurVariant
                              ? "Assign alternative plate or flange contracts to request an option B quote from this supplier"
                              : "Changes in the cards below apply specifically to this manufacturer"}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center gap-3 text-xs text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      You have not selected any manufacturers in <strong>Step 2 (Manufacturer Dispatch)</strong> yet. You can preview baseline project contracts or return to Step 2 to assign fabricators and evaluate corresponding SOW allocation rules.
                    </span>
                  </div>
                )}

                {/* INTERNAL-ONLY TIER-2 LEAD TIME & READINESS (NEVER SHOWN IN SUPPLIER PORTAL) */}
                {(() => {
                  const curKey = activeContractTm || newRfqManufacturers[0] || "";
                  if (!curKey) return null;
                  const curBaseName = curKey.includes(" [Var.") ? curKey.split(" [Var.")[0] : curKey;
                  const matchedMfr = manufacturers.find(
                    (m) => m.name.toLowerCase().trim() === curBaseName.toLowerCase().trim()
                  );
                  const tmIdx = Math.max(0, newRfqManufacturers.indexOf(curKey));
                  const effectiveTmSchedule = getEffectiveScheduleForManufacturer(curKey, tmIdx);
                  const firstExw =
                    effectiveTmSchedule?.firstExwDate ||
                    effectiveTmSchedule?.weeklySchedule?.[0]?.date ||
                    null;
                  const towerLabel = `${newRfqModel || ""} ${selectedProject?.model || ""}`.toUpperCase();
                  const isTcs = towerLabel.includes("TCS");

                  return (
                    <Tier2LeadTimePanel
                      manufacturerId={matchedMfr?.id}
                      manufacturerName={curBaseName}
                      manufacturerCountry={matchedMfr?.country}
                      firstExwDate={firstExw}
                      isTcsTower={isTcs}
                      steelAllocations={newRfqSteelAllocations}
                      steelFallbackContractId={newRfqContract}
                      steelFallbackSupplier={newRfqProvider}
                      flangesAllocations={newRfqFlangesAllocations}
                      flangesFallbackContractId={newRfqFlangesContract}
                      flangesFallbackSupplier={newRfqFlangesProvider}
                      doorFramesAllocations={newRfqDoorFramesAllocations}
                      internalsAllocations={newRfqInternalsAllocations}
                      internalsFallbackContractId={newRfqInternalsContract}
                      internalsFallbackSupplier={newRfqInternalsProvider}
                      steelContracts={steelContractsDB || []}
                      flangesContracts={flangesContractsDB || []}
                      doorFramesContracts={doorFramesContractsDB || []}
                      internalsContracts={internalsContractsDB || []}
                      internalsPricelists={internalsPricelistsDB || []}
                      internalsLogistics={internalsLogisticsDB || []}
                    />
                  );
                })()}

                {/* 5 CONTRACT & CONVERSION SECTIONS (FULL-WIDTH VERTICAL STACK) */}
                <div className="space-y-4">
                  {/* Quick Expand / Collapse Controls */}
                  <div className="flex items-center justify-between text-xs text-muted-foreground px-1 pb-1">
                    <span>Direct buy & conversion contracts ({Object.values(expandedContracts).filter(Boolean).length}/5 expanded)</span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setExpandedContracts({ steel: true, flanges: true, doorframes: true, internals: true, conversion: true })}
                        className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Expand all
                      </Button>
                      <span className="text-muted-foreground/30">•</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setExpandedContracts({ steel: false, flanges: false, doorframes: false, internals: false, conversion: false })}
                        className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Collapse all
                      </Button>
                    </div>
                  </div>

                  {/* 1. STEEL ALLOCATION */}
                  <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden">
                    <div
                      onClick={() => toggleContractExpanded("steel")}
                      className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
                    >
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {expandedContracts.steel ? (
                          <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                        )}
                        <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                          <Layers className="h-4 w-4 text-primary" /> 1. Steel Plates Contract
                        </span>
                        {newRfqSteel > 0 ? (
                          <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/25">
                            Demand: {newRfqSteel.toLocaleString()} t Net (~{computeDefaultGrossSteel(newRfqSteel).toLocaleString()} t Gross)
                          </Badge>
                        ) : newRfqProjectName ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] font-mono bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 font-semibold gap-1"
                            title="MTF steel plate weight is not available in Tower Catalog for this tower model (fail-closed to 0 t; no fallback weight invented)."
                          >
                            <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                            0 t · MTF Steel Weight Missing
                          </Badge>
                        ) : null}
                        {newRfqSteelAllocations.length > 1 ? (
                          <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                            {newRfqSteelAllocations.length} Contracts • {newRfqSteelAllocations.map((a) => `${a.supplierName || "—"}: ${a.allocatedQty || 0}t`).join(" + ")}
                          </Badge>
                        ) : newRfqProvider ? (
                          <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                            {newRfqProvider} • {newRfqContract || "SPOT"}
                          </Badge>
                        ) : null}
                        {newRfqSteel > 0 && (
                          <Badge variant="secondary" className="text-[10px] font-mono font-semibold text-foreground bg-muted/50 border border-border/60">
                            €{totalSteelEstimatedCost.toLocaleString()}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        {newRfqProjectName && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isSteelLocked) {
                              setOverridePrompt({
                                open: true,
                                componentType: "steel",
                                originalContractId: newRfqContract || "CTR-DEFAULT-STEEL",
                                pendingContractId: newRfqContract || "CTR-DEFAULT-STEEL",
                                pendingSupplier: newRfqProvider,
                                reason: "",
                                onConfirm: (reason) => {
                                  setIsSteelLocked(false);
                                  updateActiveTmContracts({ isSteelLocked: false });
                                  const originalSummary = formatContractSnapshotSummary({
                                    provider: newRfqProvider,
                                    contract: newRfqContract || "CTR-DEFAULT-STEEL",
                                    incoterm: newRfqSteelIncoterm,
                                  });
                                  setPendingRfqOverrides((prev) => ({
                                    ...prev,
                                    steel: {
                                      originalSummary: prev.steel?.originalSummary || originalSummary,
                                      reason,
                                    },
                                  }));
                                },
                              });
                            } else {
                              setIsSteelLocked(true);
                              updateActiveTmContracts({ isSteelLocked: true });
                            }
                          }}
                          className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded font-medium transition-colors ${
                            isSteelLocked
                              ? "text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30"
                              : "text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30"
                          }`}
                        >
                          {isSteelLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                          {isSteelLocked ? "Locked (Pre-allocated)" : "Unlocked (Overridden)"}
                        </button>
                      )}
                    </div>
                  </div>

                  {expandedContracts.steel && (
                    <div className="p-4 pt-3 space-y-4 border-t border-border/40">
                      {/* Contracts List (Each with Full Contract Details & Parameters) */}
                      {(newRfqSteelAllocations.length > 0
                        ? newRfqSteelAllocations
                        : [{
                            id: "steel-fallback",
                            supplierName: newRfqProvider,
                            contractId: newRfqContract,
                            allocatedQty: newRfqSteel,
                            portOfEntry: newRfqSteelPortOfEntry,
                            exchangeRate: newRfqSteelExchangeRate,
                            logisticCost: newRfqSteelLogisticCost,
                            incoterm: newRfqSteelIncoterm,
                            handlingFeeRate: newRfqSteelHandlingFeeRate,
                            antiDumping: newRfqSteelAntiDumping,
                            tariff: newRfqSteelTariff,
                          }]
                      ).map((alloc, idx, arr) => {
                        const rowContracts = steelContractsDB.filter(
                          (c) => c.status === "active" && (alloc.supplierName ? c.supplierName === alloc.supplierName : true)
                        );
                        const contractDetails = steelContractsDB.find(
                          (c) => c.id === alloc.contractId || c.contractName === alloc.contractId
                        );
                        const cBasePrice = Number(contractDetails?.currencies?.find((p: any) => p.type === "Base Price")?.basePrice)
                          || Number(contractDetails?.currencies?.[0]?.basePrice)
                          || (contractDetails ? 0 : steelContractBasePrice);
                        const cSurcharges = contractDetails?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
                        const cLogisticCost = alloc.logisticCost !== undefined ? alloc.logisticCost : (Number(newRfqSteelLogisticCost) || 0);
                        const cQty = Number(alloc.allocatedQty) || (arr.length === 1 ? newRfqSteel : 0);
                        const cSubtotal = Math.round(cQty * (cBasePrice + cSurcharges + cLogisticCost));

                        return (
                          <div key={alloc.id || idx} className="p-3.5 rounded-xl bg-card/60 border border-border/70 space-y-3.5">
                            {/* Contract Block Header */}
                            <div className="flex items-center justify-between pb-2 border-b border-border/40">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-primary uppercase flex items-center gap-1.5">
                                  <Layers className="h-4 w-4 text-primary" />
                                  {idx === 0 ? "1. Primary Steel Contract" : `Additional Steel Contract #${idx + 1}`}
                                </span>
                                {contractDetails && (
                                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                                    {contractDetails.contractName || contractDetails.id} • {alloc.supplierName}
                                  </Badge>
                                )}
                              </div>
                              {arr.length > 1 && !isSteelLocked && (
                                <button
                                  type="button"
                                  onClick={() => removeSteelAllocation(alloc.id)}
                                  className="text-muted-foreground hover:text-destructive transition-colors p-1 flex items-center gap-1 text-xs"
                                  title="Remove Contract"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="text-[11px] hidden sm:inline">Remove</span>
                                </button>
                              )}
                            </div>

                            {/* Selectors Row: Supplier & Contract Reference (NO Allocated Volume column) */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Supplier</span>
                                <select
                                  required
                                  disabled={isSteelLocked && !!newRfqProjectName}
                                  value={alloc.supplierName}
                                  onChange={(e) => {
                                    updateSteelAllocation(alloc.id, {
                                      supplierName: e.target.value,
                                      contractId: "",
                                    });
                                  }}
                                  className="w-full h-8 text-xs bg-background rounded border border-border text-foreground px-2 disabled:opacity-60 disabled:bg-muted/40 font-medium"
                                >
                                  <option value="">-- Select Supplier --</option>
                                  {steelProvidersDB.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Contract Reference</span>
                                <select
                                  required
                                  disabled={isSteelLocked && !!newRfqProjectName}
                                  value={alloc.contractId}
                                  onChange={(e) => {
                                    updateSteelAllocation(alloc.id, { contractId: e.target.value });
                                  }}
                                  className="w-full h-8 text-xs bg-background rounded border border-border text-foreground px-2 disabled:opacity-60 disabled:bg-muted/40 font-mono"
                                >
                                  <option value="">-- Select Contract --</option>
                                  {rowContracts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.contractName || c.id}
                                    </option>
                                  ))}
                                  <option value="SPOT">SPOT Order</option>
                                </select>
                              </div>
                            </div>

                            {/* CONTRACT DETAILS (real negotiated data from the frame agreement) */}
                            <div className="pt-2 border-t border-border/50 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">Contract Details</span>
                                <span className="text-[10px] text-muted-foreground">Source: Steel Buyer module</span>
                              </div>

                              {!contractDetails ? (
                                <div className="p-3 rounded-lg border border-dashed border-border/80 bg-muted/20 text-center text-[11.5px] text-muted-foreground">
                                  Select a Contract Reference above to load negotiated base conditions, prices, allowed manufacturers, and surcharges.
                                </div>
                              ) : (
                                <div className="space-y-3">
                                  {/* 1. General Commercial Terms */}
                                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-2.5 p-3 rounded-lg bg-muted/25 border border-border/50 text-[11px]">
                                    <SteelDetailItem label="Supplier" value={`${contractDetails.supplierName} (${contractDetails.supplierCountry || "—"})`} />
                                    <SteelDetailItem label="Contract Incoterm" value={contractDetails.incoterm || (contractDetails as any).globalIncoterm || "Defined per Tower Mfr"} />
                                    <SteelDetailItem label="Settlement Currency" value={contractDetails.primaryCurrency || "EUR"} />
                                    <SteelDetailItem label="Destination Port" value={contractDetails.portOfDestination || "As per project order"} />
                                    <SteelDetailItem label="Contracted Volume" value={`${(contractDetails.targetVolumeT || 0).toLocaleString()} t`} />
                                    <SteelDetailItem label="Consumed Volume" value={`${(contractDetails.consumedVolumeT || 0).toLocaleString()} t`} />
                                    <SteelDetailItem label="Available Balance" value={`${Math.max(0, (contractDetails.targetVolumeT || 0) - (contractDetails.consumedVolumeT || 0)).toLocaleString()} t`} />
                                    <SteelDetailItem label="Order Cut-Off" value={contractDetails.orderCutOffDate ? (isNaN(Number(contractDetails.orderCutOffDate)) ? String(contractDetails.orderCutOffDate) : `${contractDetails.orderCutOffDate} wks`) : "—"} />
                                  </div>

                                  {/* 2. Base Conditions & Prices */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                                      <span>Base Conditions & Negotiated Prices</span>
                                      <span className="text-[10px] text-muted-foreground">{contractDetails.currencies?.length || 0} items</span>
                                    </div>
                                    {contractDetails.currencies && contractDetails.currencies.length > 0 ? (
                                      <div className="rounded-lg border border-border/50 overflow-hidden text-[11.5px]">
                                        <table className="w-full text-left">
                                          <thead className="bg-muted/40 text-[10.5px] text-muted-foreground uppercase border-b border-border/50">
                                            <tr>
                                              <th className="px-3 py-1.5 font-medium">Item / Price Type</th>
                                              <th className="px-3 py-1.5 font-medium">Rate / Unit Price</th>
                                              <th className="px-3 py-1.5 font-medium">Conditions / Specification</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/40">
                                            {contractDetails.currencies.map((p: any, cIdx: number) => (
                                              <tr key={cIdx} className="hover:bg-muted/15 transition-colors">
                                                <td className="px-3 py-1.5 font-semibold text-foreground">{p.type || "Base Price"}</td>
                                                <td className="px-3 py-1.5 font-mono font-bold text-foreground">
                                                  {p.currency || "EUR"} {(Number(p.basePrice) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} / t
                                                </td>
                                                <td className="px-3 py-1.5 text-muted-foreground">{p.conditions || "Standard Base Condition"}</td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded border border-border/40 bg-muted/10 text-[11px] text-muted-foreground">
                                        No specific price items registered for this contract.
                                      </div>
                                    )}
                                  </div>

                                  {/* 3. Surcharges (Registered items only) */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                                      <span>Commercial Surcharges</span>
                                      <span className="text-[10px] text-muted-foreground">{contractDetails.surcharges?.length || 0} items</span>
                                    </div>
                                    {contractDetails.surcharges && contractDetails.surcharges.length > 0 ? (
                                      <div className="rounded-lg border border-border/50 overflow-hidden text-[11.5px]">
                                        <table className="w-full text-left">
                                          <thead className="bg-muted/40 text-[10.5px] text-muted-foreground uppercase border-b border-border/50">
                                            <tr>
                                              <th className="px-3 py-1.5 font-medium">Surcharge Concept</th>
                                              <th className="px-3 py-1.5 font-medium">Amount</th>
                                              <th className="px-3 py-1.5 font-medium">Description / Applied Rule</th>
                                              <th className="px-3 py-1.5 font-medium">Type</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/40">
                                            {contractDetails.surcharges.map((s: any, sIdx: number) => (
                                              <tr key={sIdx} className="hover:bg-muted/15 transition-colors">
                                                <td className="px-3 py-1.5 font-semibold text-foreground capitalize">{s.type}</td>
                                                <td className="px-3 py-1.5 font-mono font-bold text-amber-500">
                                                  +{s.currency || "EUR"} {(Number(s.amount) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} / t
                                                </td>
                                                <td className="px-3 py-1.5 text-muted-foreground">{s.description || "—"}</td>
                                                <td className="px-3 py-1.5 text-muted-foreground">
                                                  {s.isIndexed ? `Indexed (${s.indexSource || s.formula || "Market Index"})` : "Fixed"}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded border border-border/40 bg-muted/10 text-[11px] text-muted-foreground">
                                        No additional surcharges registered in this frame agreement.
                                      </div>
                                    )}
                                  </div>

                                  {/* 4. Allowed Manufacturers & Assigned Regions */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                                      <span>Allowed Tower Manufacturers & Freight (Defined by Contract)</span>
                                      <span className="text-[10px] text-muted-foreground">{contractDetails.allowedManufacturers?.length || 0} allowed fabricators</span>
                                    </div>
                                    {contractDetails.allowedManufacturers && contractDetails.allowedManufacturers.length > 0 ? (
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                        {contractDetails.allowedManufacturers.map((m: any, mIdx: number) => (
                                          <div key={mIdx} className="p-2.5 rounded-lg bg-muted/20 border border-border/40 text-[11px] space-y-1">
                                            <div className="flex items-center justify-between">
                                              <span className="font-bold text-foreground">{m.manufacturerId}</span>
                                              <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-muted/60 text-muted-foreground border border-border/50">
                                                {m.region || "Global"}
                                              </span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-1 text-[10.5px] text-muted-foreground">
                                              <div>Incoterm: <strong className="text-foreground">{m.incoterm || "FCA"}</strong></div>
                                              <div>Freight: <strong className="text-foreground">{m.freightCost !== undefined && m.freightCost !== null ? `€${Number(m.freightCost).toLocaleString()}/t` : "—"}</strong></div>
                                              <div>Transit: <strong className="text-foreground">{m.transitTimeWeeks ? `${m.transitTimeWeeks} wks` : "—"}</strong></div>
                                              <div>MOQ: <strong className="text-foreground">{m.moqT ? `${m.moqT.toLocaleString()} t` : "—"}</strong></div>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded border border-border/40 bg-muted/10 text-[11px] text-muted-foreground">
                                        All qualified manufacturers eligible (no manufacturer restriction defined in contract).
                                      </div>
                                    )}
                                  </div>

                                  {/* 5. Plate Technical Dimensions & Supported Steel Grades */}
                                  <div className="pt-2 border-t border-border/40 space-y-1.5">
                                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                                      Plate Technical Dimensions & Supported Steel Grades
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10.5px]">
                                      <div>Thickness: <strong className="text-foreground">{contractDetails.plateConditions?.minThickness || 0} – {contractDetails.plateConditions?.maxThickness || 0} mm</strong></div>
                                      <div>Max Width: <strong className="text-foreground">{contractDetails.plateConditions?.maxWidth?.toLocaleString() || 0} mm</strong></div>
                                      <div>Max Length: <strong className="text-foreground">{contractDetails.plateConditions?.maxLength?.toLocaleString() || 0} mm</strong></div>
                                      <div>Max Weight: <strong className="text-foreground">{contractDetails.plateConditions?.maxWeight || 0} t</strong></div>
                                      <div>Steel Grades: <strong className="text-foreground">{contractDetails.plateConditions?.steelGrades?.length ? contractDetails.plateConditions.steelGrades.join(", ") : "Standard EN 10025-S355"}</strong></div>
                                    </div>
                                  </div>

                                  {contractDetails.additionalConditions && (
                                    <div className="text-[10.5px] text-muted-foreground bg-muted/10 p-2 rounded border border-border/40">
                                      <strong>Additional Conditions:</strong> {contractDetails.additionalConditions}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* ADDITIONAL PARAMETERS (to be completed by Conversion) */}
                            <div className="pt-3 border-t border-border/50 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">Additional Parameters</span>
                                <span className="text-[11px] text-muted-foreground">To be completed</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3">
                                <SteelField label="Port of Entry" hint="Port of arrival for the steel plates.">
                                  <Input
                                    type="text"
                                    value={alloc.portOfEntry ?? newRfqSteelPortOfEntry}
                                    onChange={(e) => updateSteelAllocation(alloc.id, { portOfEntry: e.target.value })}
                                    placeholder="e.g. Rotterdam / Bilbao Port"
                                    className="h-8 text-[13px] font-semibold"
                                  />
                                </SteelField>

                                <SteelField label="Exchange Rate (Contract)" hint="Defined by the Steel Buyer in the frame agreement (locked for Tower Manufacturer).">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.0001"
                                      disabled
                                      value={contractDetails?.exchangeRate ?? alloc.exchangeRate ?? newRfqSteelExchangeRate ?? 1.0}
                                      readOnly
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12 bg-muted/40 opacity-80 cursor-not-allowed"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">
                                      {contractDetails?.primaryCurrency || "EUR"}
                                    </span>
                                  </div>
                                </SteelField>

                                <SteelField label="Logistic Cost" hint="Plate freight to the fabrication facility.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="1"
                                      value={alloc.logisticCost !== undefined ? alloc.logisticCost : newRfqSteelLogisticCost}
                                      onChange={(e) => updateSteelAllocation(alloc.id, { logisticCost: Number(e.target.value) || 0 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">€/t</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Incoterm" hint="Delivery terms for the steel supply.">
                                  <select
                                    value={alloc.incoterm || newRfqSteelIncoterm}
                                    onChange={(e) => updateSteelAllocation(alloc.id, { incoterm: e.target.value })}
                                    className="w-full h-8 text-[13px] font-semibold bg-background rounded-md border border-input px-2 focus:outline-none focus:ring-1 focus:ring-primary"
                                  >
                                    <option value="FCA">FCA (Free Carrier)</option>
                                    <option value="DAP">DAP (Delivered at Place)</option>
                                    <option value="DDP">DDP (Delivered Duty Paid)</option>
                                    <option value="CIF">CIF (Cost, Insurance &amp; Freight)</option>
                                  </select>
                                </SteelField>

                                <SteelField label="Handling Fee" hint="Administrative management fee.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      value={Number(((alloc.handlingFeeRate !== undefined ? alloc.handlingFeeRate : newRfqSteelHandlingFeeRate) * 100).toFixed(1))}
                                      onChange={(e) => updateSteelAllocation(alloc.id, { handlingFeeRate: (Number(e.target.value) || 0) / 100 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-8"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">%</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Anti Dumping" hint="Anti-dumping duty surcharge.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      value={Number(((alloc.antiDumping !== undefined ? alloc.antiDumping : newRfqSteelAntiDumping) * 100).toFixed(1))}
                                      onChange={(e) => updateSteelAllocation(alloc.id, { antiDumping: (Number(e.target.value) || 0) / 100 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-8"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">%</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Tariff" hint="Customs import tariff.">
                                  <Input
                                    type="text"
                                    value={alloc.tariff ?? newRfqSteelTariff}
                                    onChange={(e) => updateSteelAllocation(alloc.id, { tariff: e.target.value })}
                                    placeholder="e.g. 0.0% or 3.7%"
                                    className="h-8 text-[13px] font-semibold tabular-nums"
                                  />
                                </SteelField>

                                <SteelField
                                  label="Quantity"
                                  hint={
                                    idx === 0 && arr.length === 1
                                      ? `Net ${newRfqSteel.toLocaleString()} t | Gross (+3% scrap) ~${Math.round(newRfqSteel * 1.03).toLocaleString()} t`
                                      : "Allocated volume for this contract in Net tonnes (t)"
                                  }
                                >
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      min="0"
                                      step="any"
                                      value={alloc.allocatedQty !== undefined && alloc.allocatedQty !== 0 ? alloc.allocatedQty : (arr.length === 1 && newRfqSteel > 0 ? newRfqSteel : (alloc.allocatedQty || ""))}
                                      onChange={(e) => {
                                        const val = Math.max(0, Number(e.target.value));
                                        updateSteelAllocation(alloc.id, { allocatedQty: val });
                                        if (idx === 0 && arr.length === 1) {
                                          setNewRfqSteel(val);
                                          setNewRfqBOM((prev) =>
                                            prev.map((item) =>
                                              item.type === "steel"
                                                ? {
                                                    ...item,
                                                    qty: val,
                                                    totalPrice: Math.round(val * (item.unitPrice || 1250.5)),
                                                  }
                                                : item
                                            )
                                          );
                                        }
                                      }}
                                      placeholder="e.g. 150"
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-8"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">t</span>
                                  </div>
                                </SteelField>
                              </div>
                            </div>

                            {/* Estimated Contract Subtotal */}
                            <div className="flex flex-wrap items-center justify-between pt-3 border-t border-border/60 text-[11px] gap-2">
                              <div className="flex items-center gap-3 text-muted-foreground text-[10.5px]">
                                <span>
                                  Contract Base: <strong className="text-foreground">{cBasePrice > 0 ? `${contractDetails?.primaryCurrency || "EUR"} ${cBasePrice.toLocaleString("en-US", { minimumFractionDigits: 2 })}/t` : "—"}</strong>
                                </span>
                                {cSurcharges > 0 && (
                                  <>
                                    <span>•</span>
                                    <span>
                                      Surcharges: <strong className="text-amber-500">+{contractDetails?.primaryCurrency || "EUR"} {cSurcharges.toLocaleString("en-US", { minimumFractionDigits: 2 })}/t</strong>
                                    </span>
                                  </>
                                )}
                                <span>•</span>
                                <span>
                                  Logistic Cost (to TM): <strong className="text-foreground">€{Number(cLogisticCost).toFixed(0)}/t ({alloc.incoterm || newRfqSteelIncoterm})</strong>
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-muted-foreground">{arr.length > 1 ? `Contract #${idx + 1} Subtotal` : "Estimated Steel Direct Buy"}</span>
                                <span className="text-[13px] font-semibold tabular-nums text-foreground bg-muted/40 px-2.5 py-1 rounded-md border border-border">
                                  €{cSubtotal.toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Consolidated Volume & Cost Summary (when more than 1 contract) */}
                      {(newRfqSteelAllocations.length > 1) && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground font-medium">Consolidated Steel Volume:</span>
                            <Badge
                              variant="outline"
                              className={`text-xs font-mono font-medium ${
                                totalAllocatedSteel === newRfqSteel
                                  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                                  : totalAllocatedSteel < newRfqSteel
                                  ? "border-amber-500/40 text-amber-400 bg-amber-500/10"
                                  : "border-rose-500/40 text-rose-400 bg-rose-500/10"
                              }`}
                            >
                              {totalAllocatedSteel.toLocaleString()} / {newRfqSteel.toLocaleString()} t Net (
                              {totalAllocatedSteel === newRfqSteel
                                ? "100% Covered"
                                : totalAllocatedSteel < newRfqSteel
                                ? `${(newRfqSteel - totalAllocatedSteel).toLocaleString()} t Unallocated`
                                : `Exceeds demand by ${(totalAllocatedSteel - newRfqSteel).toLocaleString()} t`}
                              )
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground font-medium">Total Estimated Steel Direct Buy:</span>
                            <span className="text-sm font-bold font-mono text-foreground bg-background px-3 py-1 rounded-md border border-border">
                              €{totalSteelEstimatedCost.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Add Contract Button at the end of all contracts */}
                      <div className="flex justify-end pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (isSteelLocked && !!newRfqProjectName) {
                              setOverridePrompt({
                                open: true,
                                componentType: "steel",
                                originalContractId: newRfqContract || "CTR-DEFAULT-STEEL",
                                pendingContractId: newRfqContract || "CTR-DEFAULT-STEEL",
                                pendingSupplier: newRfqProvider,
                                reason: "",
                                onConfirm: (reason) => {
                                  setIsSteelLocked(false);
                                  updateActiveTmContracts({ isSteelLocked: false });
                                  const originalSummary = formatContractSnapshotSummary({
                                    provider: newRfqProvider,
                                    contract: newRfqContract || "CTR-DEFAULT-STEEL",
                                    incoterm: newRfqSteelIncoterm,
                                  });
                                  setPendingRfqOverrides((prev) => ({
                                    ...prev,
                                    steel: {
                                      originalSummary: prev.steel?.originalSummary || originalSummary,
                                      reason,
                                    },
                                  }));
                                  addSteelAllocation();
                                },
                              });
                            } else {
                              addSteelAllocation();
                            }
                          }}
                          className="h-8 text-xs gap-1.5 border-dashed hover:border-primary/50"
                        >
                          {isSteelLocked && !!newRfqProjectName ? (
                            <>
                              <Lock className="h-3 w-3 text-amber-400" />
                              <span>Unlock to Add Contract</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3 w-3 text-primary" />
                              <span>Add Additional Contract / Supplier</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
              </div>

              {/* 2. FLANGES ALLOCATION */}
              <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden">
                <div
                  onClick={() => toggleContractExpanded("flanges")}
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {expandedContracts.flanges ? (
                      <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                      <CircleDot className="h-4 w-4 text-primary" /> 2. Flanges Contract
                    </span>
                    {newRfqFlanges > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-mono bg-blue-500/10 text-blue-400 border border-blue-500/25">
                        Demand: {newRfqFlanges} complete sets
                      </Badge>
                    )}
                    {newRfqFlangesAllocations.length > 1 ? (
                      <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                        {newRfqFlangesAllocations.length} Contracts • {newRfqFlangesAllocations.map((a) => `${a.supplierName || "—"}: ${a.allocatedQty || 0} sets`).join(" + ")}
                      </Badge>
                    ) : newRfqFlangesProvider ? (
                      <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                        {newRfqFlangesProvider} • {newRfqFlangesContract || "SPOT"}
                      </Badge>
                    ) : null}
                    {newRfqFlanges > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-mono font-semibold text-foreground bg-muted/50 border border-border/60">
                        €{totalFlangesEstimatedCost.toLocaleString()}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {newRfqProjectName && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isFlangesLocked) {
                              setOverridePrompt({
                                open: true,
                                componentType: "flanges",
                                originalContractId: newRfqFlangesContract || "CTR-DEFAULT-FLANGE",
                                pendingContractId: newRfqFlangesContract || "CTR-DEFAULT-FLANGE",
                                pendingSupplier: newRfqFlangesProvider,
                                reason: "",
                                onConfirm: (reason) => {
                                  setIsFlangesLocked(false);
                                  updateActiveTmContracts({ isFlangesLocked: false });
                                  const originalSummary = formatContractSnapshotSummary({
                                    provider: newRfqFlangesProvider,
                                    contract: newRfqFlangesContract || "CTR-DEFAULT-FLANGE",
                                    incoterm: newRfqFlangesIncoterm,
                                  });
                                  setPendingRfqOverrides((prev) => ({
                                    ...prev,
                                    flanges: {
                                      originalSummary: prev.flanges?.originalSummary || originalSummary,
                                      reason,
                                    },
                                  }));
                                },
                              });
                            } else {
                              setIsFlangesLocked(true);
                              updateActiveTmContracts({ isFlangesLocked: true });
                            }
                          }}
                          className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded font-medium transition-colors ${
                            isFlangesLocked
                              ? "text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30"
                              : "text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30"
                          }`}
                        >
                          {isFlangesLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                          {isFlangesLocked ? "Locked (Pre-allocated)" : "Unlocked (Overridden)"}
                        </button>
                      )}
                    </div>
                  </div>

                  {expandedContracts.flanges && (
                    <div className="p-4 pt-3 space-y-4 border-t border-border/40">
                      {/* Contracts List (Each with Full Contract Details & Parameters) */}
                      {(newRfqFlangesAllocations.length > 0
                        ? newRfqFlangesAllocations
                        : [{
                            id: "flanges-fallback",
                            supplierName: newRfqFlangesProvider,
                            contractId: newRfqFlangesContract,
                            allocatedQty: newRfqFlanges,
                            portOfEntry: newRfqFlangesPortOfEntry,
                            exchangeRate: newRfqFlangesExchangeRate,
                            logisticCost: newRfqFlangesLogisticCost,
                            incoterm: newRfqFlangesIncoterm,
                            handlingFeeRate: newRfqFlangesHandlingFeeRate,
                            antiDumping: newRfqFlangesAntiDumping,
                            tariff: newRfqFlangesTariff,
                          }]
                      ).map((alloc, idx, arr) => {
                        const rowContracts = flangesContractsDB.filter(
                          (c) => c.status === "active" && (alloc.supplierName ? c.supplierName === alloc.supplierName : true)
                        );
                        const contractDetails = flangesContractsDB.find(
                          (c: any) => c.id === alloc.contractId || c.contractName === alloc.contractId
                        );
                        const rawBase = Number(contractDetails?.currencies?.[0]?.basePrice) || 0;
                        const pricePerSet = rawBase > 0 ? (rawBase <= 10 ? rawBase * 50000 : (rawBase <= 1000 ? rawBase * 50 : rawBase)) : flangePricePerSet;
                        const surcharges = contractDetails?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
                        const logistic = alloc.logisticCost !== undefined ? alloc.logisticCost : (Number(newRfqFlangesLogisticCost) || 0);
                        const qty = Number(alloc.allocatedQty) || (arr.length === 1 ? newRfqFlanges : 0);
                        const subtotal = Math.round(qty * (pricePerSet + surcharges + logistic));

                        return (
                          <div key={alloc.id || idx} className="p-3.5 rounded-xl bg-card/60 border border-border/70 space-y-3.5">
                            {/* Contract Block Header */}
                            <div className="flex items-center justify-between pb-2 border-b border-border/40">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-primary uppercase flex items-center gap-1.5">
                                  <CircleDot className="h-4 w-4 text-primary" />
                                  {idx === 0 ? "1. Primary Flanges Contract" : `Additional Flanges Contract #${idx + 1}`}
                                </span>
                                {contractDetails && (
                                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                                    {contractDetails.contractName || contractDetails.id} • {alloc.supplierName}
                                  </Badge>
                                )}
                              </div>
                              {arr.length > 1 && !isFlangesLocked && (
                                <button
                                  type="button"
                                  onClick={() => removeFlangesAllocation(alloc.id)}
                                  className="text-muted-foreground hover:text-destructive transition-colors p-1 flex items-center gap-1 text-xs"
                                  title="Remove Contract"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="text-[11px] hidden sm:inline">Remove</span>
                                </button>
                              )}
                            </div>

                            {/* Selectors Row: Supplier & Contract Reference (NO Allocated Quantity column) */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Supplier</span>
                                <select
                                  required
                                  disabled={isFlangesLocked && !!newRfqProjectName}
                                  value={alloc.supplierName}
                                  onChange={(e) => {
                                    updateFlangesAllocation(alloc.id, {
                                      supplierName: e.target.value,
                                      contractId: "",
                                    });
                                  }}
                                  className="w-full h-8 text-xs bg-background rounded border border-border text-foreground px-2 disabled:opacity-60 disabled:bg-muted/40 font-medium"
                                >
                                  <option value="">-- Select Supplier --</option>
                                  {flangesProvidersDB.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Contract Reference</span>
                                <select
                                  required
                                  disabled={isFlangesLocked && !!newRfqProjectName}
                                  value={alloc.contractId}
                                  onChange={(e) => {
                                    updateFlangesAllocation(alloc.id, { contractId: e.target.value });
                                  }}
                                  className="w-full h-8 text-xs bg-background rounded border border-border text-foreground px-2 disabled:opacity-60 disabled:bg-muted/40 font-mono"
                                >
                                  <option value="">-- Select Contract --</option>
                                  {rowContracts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.contractName || c.id}
                                    </option>
                                  ))}
                                  <option value="SPOT">SPOT Order</option>
                                </select>
                              </div>
                            </div>

                            {/* FLANGES CONTRACT DETAILS (real negotiated data from the frame agreement) */}
                            <div className="pt-2 border-t border-border/50 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">Contract Details</span>
                                <span className="text-[10px] text-muted-foreground">Source: Flanges Buyer module</span>
                              </div>

                              {!contractDetails ? (
                                <div className="p-3 rounded-lg border border-dashed border-border/80 bg-muted/20 text-center text-[11.5px] text-muted-foreground">
                                  Select a Contract Reference above to load negotiated base conditions, prices, allowed manufacturers, and surcharges.
                                </div>
                              ) : (
                                <div className="space-y-3">
                                  {/* 1. General Commercial Terms */}
                                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-2.5 p-3 rounded-lg bg-muted/25 border border-border/50 text-[11px]">
                                    <SteelDetailItem label="Supplier" value={`${contractDetails.supplierName} (${contractDetails.supplierCountry || "—"})`} />
                                    <SteelDetailItem label="Contract Incoterm" value={contractDetails.incoterm || (contractDetails as any).globalIncoterm || "Defined per Tower Mfr"} />
                                    <SteelDetailItem label="Settlement Currency" value={(contractDetails as any).primaryCurrency || contractDetails.currencies?.[0]?.currency || "EUR"} />
                                    <SteelDetailItem label="Destination Port" value={(contractDetails as any).portOfDestination || "As per project order"} />
                                    <SteelDetailItem
                                      label="Contracted Volume"
                                      value={
                                        contractDetails.targetVolumeSets
                                          ? `${Number(contractDetails.targetVolumeSets).toLocaleString()} sets`
                                          : (contractDetails.targetVolumeKg ? `${Math.round(Number(contractDetails.targetVolumeKg) / 1000).toLocaleString()} t` : "—")
                                      }
                                    />
                                    <SteelDetailItem
                                      label="Consumed Volume"
                                      value={
                                        contractDetails.consumedVolumeSets
                                          ? `${Number(contractDetails.consumedVolumeSets).toLocaleString()} sets`
                                          : (contractDetails.consumedVolumeKg ? `${Math.round(Number(contractDetails.consumedVolumeKg) / 1000).toLocaleString()} t` : "0 sets")
                                      }
                                    />
                                    <SteelDetailItem
                                      label="Available Balance"
                                      value={
                                        contractDetails.targetVolumeSets
                                          ? `${Math.max(0, (contractDetails.targetVolumeSets || 0) - (contractDetails.consumedVolumeSets || 0)).toLocaleString()} sets`
                                          : (contractDetails.targetVolumeKg ? `${Math.max(0, Math.round(((contractDetails.targetVolumeKg || 0) - (contractDetails.consumedVolumeKg || 0)) / 1000)).toLocaleString()} t` : "0 sets")
                                      }
                                    />
                                    <SteelDetailItem label="Order Cut-Off" value={contractDetails.orderCutOffDate ? (isNaN(Number(contractDetails.orderCutOffDate)) ? String(contractDetails.orderCutOffDate) : `${contractDetails.orderCutOffDate} wks`) : "—"} />
                                  </div>

                                  {/* 2. Base Conditions & Prices */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                                      <span>Base Conditions & Negotiated Prices</span>
                                      <span className="text-[10px] text-muted-foreground">{contractDetails.currencies?.length || 0} items</span>
                                    </div>
                                    {contractDetails.currencies && contractDetails.currencies.length > 0 ? (
                                      <div className="rounded-lg border border-border/50 overflow-hidden text-[11.5px]">
                                        <table className="w-full text-left">
                                          <thead className="bg-muted/40 text-[10.5px] text-muted-foreground uppercase border-b border-border/50">
                                            <tr>
                                              <th className="px-3 py-1.5 font-medium">Item / Price Type</th>
                                              <th className="px-3 py-1.5 font-medium">Rate / Unit Price</th>
                                              <th className="px-3 py-1.5 font-medium">Conditions / Specification</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/40">
                                            {contractDetails.currencies.map((p: any, cIdx: number) => {
                                              const unit = Number(p.basePrice) > 100 ? "set" : "kg";
                                              return (
                                                <tr key={cIdx} className="hover:bg-muted/15 transition-colors">
                                                  <td className="px-3 py-1.5 font-semibold text-foreground flex items-center gap-2">
                                                    <span>{p.type || "Base Price"}</span>
                                                    {p.tierLabel && (
                                                      <Badge variant="outline" className="text-[9.5px] font-mono bg-muted/30">
                                                        {p.tierLabel}
                                                      </Badge>
                                                    )}
                                                  </td>
                                                  <td className="px-3 py-1.5 font-mono font-bold text-foreground">
                                                    {p.currency || "EUR"} {(Number(p.basePrice) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} / {unit}
                                                  </td>
                                                  <td className="px-3 py-1.5 text-muted-foreground">
                                                    {p.conditions || (p.minDiameter !== undefined && p.maxDiameter !== undefined ? `Ø ${p.minDiameter}m – ${p.maxDiameter}m` : "Standard Base Condition")}
                                                  </td>
                                                </tr>
                                              );
                                            })}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded border border-border/40 bg-muted/10 text-[11px] text-muted-foreground">
                                        No specific price items registered for this contract.
                                      </div>
                                    )}
                                  </div>

                                  {/* 3. Surcharges */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                                      <span>Commercial Surcharges</span>
                                      <span className="text-[10px] text-muted-foreground">{contractDetails.surcharges?.length || 0} items</span>
                                    </div>
                                    {contractDetails.surcharges && contractDetails.surcharges.length > 0 ? (
                                      <div className="rounded-lg border border-border/50 overflow-hidden text-[11.5px]">
                                        <table className="w-full text-left">
                                          <thead className="bg-muted/40 text-[10.5px] text-muted-foreground uppercase border-b border-border/50">
                                            <tr>
                                              <th className="px-3 py-1.5 font-medium">Surcharge Concept</th>
                                              <th className="px-3 py-1.5 font-medium">Amount</th>
                                              <th className="px-3 py-1.5 font-medium">Description / Applied Rule</th>
                                              <th className="px-3 py-1.5 font-medium">Type</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/40">
                                            {contractDetails.surcharges.map((s: any, sIdx: number) => (
                                              <tr key={sIdx} className="hover:bg-muted/15 transition-colors">
                                                <td className="px-3 py-1.5 font-semibold text-foreground capitalize">{s.type}</td>
                                                <td className="px-3 py-1.5 font-mono font-bold text-amber-500">
                                                  +{s.currency || "EUR"} {(Number(s.amount) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} / kg
                                                </td>
                                                <td className="px-3 py-1.5 text-muted-foreground">{s.description || "—"}</td>
                                                <td className="px-3 py-1.5 text-muted-foreground">
                                                  {s.isIndexed ? `Indexed (${s.indexSource || s.formula || "Market Index"})` : "Fixed"}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded border border-border/40 bg-muted/10 text-[11px] text-muted-foreground">
                                        No additional surcharges registered in this frame agreement.
                                      </div>
                                    )}
                                  </div>

                                  {/* 5. Flange Technical Specifications */}
                                  <div className="p-2.5 rounded-lg bg-muted/15 border border-border/40 text-[11px] space-y-1.5">
                                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                                      Flange Technical Scope & Forging Dimensions
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10.5px]">
                                      <div>Diameter Class: <strong className="text-foreground">{contractDetails.diameterClass || "Medium / Heavy Ring"}</strong></div>
                                      <div>Component Scope: <strong className="text-foreground">Forged Tower Ring Flanges</strong></div>
                                      <div>Standards: <strong className="text-foreground">EN 10222-2 / EN 10025-3</strong></div>
                                    </div>
                                  </div>

                                  {contractDetails.additionalConditions && (
                                    <div className="text-[10.5px] text-muted-foreground bg-muted/10 p-2 rounded border border-border/40">
                                      <strong>Additional Conditions:</strong> {contractDetails.additionalConditions}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* ADDITIONAL PARAMETERS (to be completed by Conversion) */}
                            <div className="pt-3 border-t border-border/50 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">Additional Parameters</span>
                                <span className="text-[11px] text-muted-foreground">To be completed</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3">
                                <SteelField label="Port of Entry" hint="Port of arrival for the flange sets.">
                                  <Input
                                    type="text"
                                    value={alloc.portOfEntry ?? newRfqFlangesPortOfEntry}
                                    onChange={(e) => updateFlangesAllocation(alloc.id, { portOfEntry: e.target.value })}
                                    placeholder="e.g. Rotterdam / Bilbao Port"
                                    className="h-8 text-[13px] font-semibold"
                                  />
                                </SteelField>

                                <SteelField label="Exchange Rate" hint="Currency parity for commercial settlement.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.0001"
                                      value={alloc.exchangeRate ?? newRfqFlangesExchangeRate}
                                      onChange={(e) => updateFlangesAllocation(alloc.id, { exchangeRate: Number(e.target.value) || 1.0 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">EUR</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Logistic Cost" hint="Flange sets freight to fabrication facility.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="1"
                                      value={alloc.logisticCost !== undefined ? alloc.logisticCost : newRfqFlangesLogisticCost}
                                      onChange={(e) => updateFlangesAllocation(alloc.id, { logisticCost: Number(e.target.value) || 0 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">€/set</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Incoterm" hint="Delivery terms for the flange sets.">
                                  <select
                                    value={alloc.incoterm || newRfqFlangesIncoterm}
                                    onChange={(e) => updateFlangesAllocation(alloc.id, { incoterm: e.target.value })}
                                    className="h-8 text-[13px] font-semibold bg-background rounded border border-border text-foreground px-2 w-full"
                                  >
                                    <option value="FCA">FCA - Free Carrier</option>
                                    <option value="DAP">DAP - Delivered at Place</option>
                                    <option value="DDP">DDP - Delivered Duty Paid</option>
                                    <option value="CIF">CIF - Cost, Insurance &amp; Freight</option>
                                    <option value="CFR">CFR - Cost and Freight</option>
                                    <option value="FOB">FOB - Free on Board</option>
                                    <option value="EXW">EXW - Ex Works</option>
                                  </select>
                                </SteelField>

                                <SteelField label="Handling Fee (%)" hint="Nordex commercial management fee.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      value={Number(((alloc.handlingFeeRate !== undefined ? alloc.handlingFeeRate : newRfqFlangesHandlingFeeRate) * 100).toFixed(1))}
                                      onChange={(e) => updateFlangesAllocation(alloc.id, { handlingFeeRate: (Number(e.target.value) || 0) / 100 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-8"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">%</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Anti-Dumping (%)" hint="Applicable anti-dumping import duty.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      value={Number(((alloc.antiDumping !== undefined ? alloc.antiDumping : newRfqFlangesAntiDumping) * 100).toFixed(1))}
                                      onChange={(e) => updateFlangesAllocation(alloc.id, { antiDumping: (Number(e.target.value) || 0) / 100 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-8"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">%</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Tariff" hint="Customs import tariff.">
                                  <Input
                                    type="text"
                                    value={alloc.tariff ?? newRfqFlangesTariff}
                                    onChange={(e) => updateFlangesAllocation(alloc.id, { tariff: e.target.value })}
                                    placeholder="e.g. 0.0% or 14.9%"
                                    className="h-8 text-[13px] font-semibold tabular-nums"
                                  />
                                </SteelField>

                                <SteelField
                                  label="Quantity"
                                  hint={
                                    idx === 0 && arr.length === 1
                                      ? (newRfqFlanges > 0
                                          ? `${newRfqFlanges} complete sets (~${Math.round(newRfqFlanges * 50)} t steel flanges)`
                                          : "Demand in full tower sets (allows decimals e.g. 1.2 or 1.8)")
                                      : "Allocated quantity for this contract in sets"
                                  }
                                >
                                  <div className="relative flex items-center">
                                    <Input
                                      type="text"
                                      inputMode="decimal"
                                      value={alloc.allocatedQty !== undefined && alloc.allocatedQty !== 0 ? String(alloc.allocatedQty) : (arr.length === 1 && newRfqFlanges > 0 ? (newRfqFlangesStr || String(newRfqFlanges)) : (alloc.allocatedQty || ""))}
                                      onChange={(e) => {
                                        const raw = e.target.value.replace(/,/g, ".");
                                        if (raw === "" || /^\d*\.?\d*$/.test(raw)) {
                                          const parsed = parseFloat(raw);
                                          const val = isNaN(parsed) ? 0 : Math.max(0, parsed);
                                          updateFlangesAllocation(alloc.id, { allocatedQty: val });
                                          if (idx === 0 && arr.length === 1) {
                                            setNewRfqFlangesStr(raw);
                                            setNewRfqFlanges(val);
                                            updateActiveTmContracts({ flangesQuantity: val });
                                            setNewRfqBOM((prev) =>
                                              prev.map((item) =>
                                                item.type === "flanges"
                                                  ? {
                                                      ...item,
                                                      qty: val,
                                                      totalPrice: Math.round(val * (item.unitPrice || flangePricePerSet)),
                                                    }
                                                  : item
                                              )
                                            );
                                          }
                                        }
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === ",") {
                                          e.preventDefault();
                                        }
                                      }}
                                      placeholder="e.g. 1.2 or 1.8"
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">sets</span>
                                  </div>
                                </SteelField>
                              </div>
                            </div>

                            {/* Estimated Contract Subtotal */}
                            <div className="flex flex-wrap items-center justify-between pt-3 border-t border-border/60 text-[11px] gap-2">
                              <div className="flex items-center gap-3 text-muted-foreground text-[10.5px]">
                                <span>
                                  Contract Base:{" "}
                                  <strong className="text-foreground">
                                    {rawBase > 0
                                      ? `${contractDetails?.currencies?.[0]?.currency || "EUR"} ${rawBase.toLocaleString("en-US", { minimumFractionDigits: 2 })} / ${rawBase > 100 ? "set" : "kg"}`
                                      : "—"}
                                  </strong>
                                </span>
                                {surcharges > 0 && (
                                  <>
                                    <span>•</span>
                                    <span>
                                      Surcharges:{" "}
                                      <strong className="text-amber-500">
                                        +{contractDetails?.currencies?.[0]?.currency || "EUR"} {surcharges.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                                      </strong>
                                    </span>
                                  </>
                                )}
                                <span>•</span>
                                <span>
                                  Logistic Cost (to TM):{" "}
                                  <strong className="text-foreground">
                                    €{Number(logistic).toFixed(0)}/set ({alloc.incoterm || newRfqFlangesIncoterm})
                                  </strong>
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-muted-foreground">{arr.length > 1 ? `Contract #${idx + 1} Subtotal` : "Estimated Flanges Direct Buy"}</span>
                                <span className="text-[13px] font-semibold tabular-nums text-foreground bg-muted/40 px-2.5 py-1 rounded-md border border-border">
                                  €{subtotal.toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Consolidated Quantity & Cost Summary (when more than 1 contract) */}
                      {(newRfqFlangesAllocations.length > 1) && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground font-medium">Consolidated Flanges Quantity:</span>
                            <Badge
                              variant="outline"
                              className={`text-xs font-mono font-medium ${
                                totalAllocatedFlanges === newRfqFlanges
                                  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                                  : totalAllocatedFlanges < newRfqFlanges
                                  ? "border-amber-500/40 text-amber-400 bg-amber-500/10"
                                  : "border-rose-500/40 text-rose-400 bg-rose-500/10"
                              }`}
                            >
                              {totalAllocatedFlanges} / {newRfqFlanges} sets (
                              {totalAllocatedFlanges === newRfqFlanges
                                ? "100% Covered"
                                : totalAllocatedFlanges < newRfqFlanges
                                ? `${newRfqFlanges - totalAllocatedFlanges} sets Unallocated`
                                : `Exceeds demand by ${totalAllocatedFlanges - newRfqFlanges} sets`}
                              )
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground font-medium">Total Estimated Flanges Direct Buy:</span>
                            <span className="text-sm font-bold font-mono text-foreground bg-background px-3 py-1 rounded-md border border-border">
                              €{totalFlangesEstimatedCost.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Add Contract Button at the end of all contracts */}
                      <div className="flex justify-end pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (isFlangesLocked && !!newRfqProjectName) {
                              setOverridePrompt({
                                open: true,
                                componentType: "flanges",
                                originalContractId: newRfqFlangesContract || "CTR-DEFAULT-FLANGE",
                                pendingContractId: newRfqFlangesContract || "CTR-DEFAULT-FLANGE",
                                pendingSupplier: newRfqFlangesProvider,
                                reason: "",
                                onConfirm: (reason) => {
                                  setIsFlangesLocked(false);
                                  updateActiveTmContracts({ isFlangesLocked: false });
                                  const originalSummary = formatContractSnapshotSummary({
                                    provider: newRfqFlangesProvider,
                                    contract: newRfqFlangesContract || "CTR-DEFAULT-FLANGE",
                                    incoterm: newRfqFlangesIncoterm,
                                  });
                                  setPendingRfqOverrides((prev) => ({
                                    ...prev,
                                    flanges: {
                                      originalSummary: prev.flanges?.originalSummary || originalSummary,
                                      reason,
                                    },
                                  }));
                                  addFlangesAllocation();
                                },
                              });
                            } else {
                              addFlangesAllocation();
                            }
                          }}
                          className="h-8 text-xs gap-1.5 border-dashed hover:border-primary/50"
                        >
                          {isFlangesLocked && !!newRfqProjectName ? (
                            <>
                              <Lock className="h-3 w-3 text-amber-400" />
                              <span>Unlock to Add Contract</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3 w-3 text-primary" />
                              <span>Add Additional Contract / Supplier</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
              </div>

              {/* 3. DOOR FRAMES ALLOCATION */}
              <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden">
                <div
                  onClick={() => toggleContractExpanded("doorframes")}
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {expandedContracts.doorframes ? (
                      <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                      <DoorClosed className="h-4 w-4 text-primary" /> 3. Door Frames Contract
                    </span>
                    {newRfqDoorFrames > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/25">
                        Demand: {newRfqDoorFrames} sets
                      </Badge>
                    )}
                    {newRfqDoorFramesAllocations.length > 1 ? (
                      <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                        {newRfqDoorFramesAllocations.length} Contracts • {newRfqDoorFramesAllocations.map((a) => `${a.supplierName || "—"}: ${a.allocatedQty || 0} sets`).join(" + ")}
                      </Badge>
                    ) : newRfqDoorFramesProvider ? (
                      <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                        {newRfqDoorFramesProvider} • {newRfqDoorFramesContract || "SPOT"}
                      </Badge>
                    ) : null}
                    {newRfqDoorFrames > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-mono font-semibold text-foreground bg-muted/50 border border-border/60">
                        €{totalDoorFramesEstimatedCost.toLocaleString()}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {newRfqProjectName && (
                        <button
                          type="button"
                          onClick={() => {
                            if (isDoorFramesLocked) {
                              setOverridePrompt({
                                open: true,
                                componentType: "door_frames",
                                originalContractId: newRfqDoorFramesContract || "CTR-DEFAULT-DF",
                                pendingContractId: newRfqDoorFramesContract || "CTR-DEFAULT-DF",
                                pendingSupplier: newRfqDoorFramesProvider,
                                reason: "",
                                onConfirm: (reason) => {
                                  setIsDoorFramesLocked(false);
                                  updateActiveTmContracts({ isDoorFramesLocked: false });
                                  const originalSummary = formatContractSnapshotSummary({
                                    provider: newRfqDoorFramesProvider,
                                    contract: newRfqDoorFramesContract || "CTR-DEFAULT-DF",
                                    incoterm: newRfqDoorFramesIncoterm,
                                  });
                                  setPendingRfqOverrides((prev) => ({
                                    ...prev,
                                    door_frames: {
                                      originalSummary: prev.door_frames?.originalSummary || originalSummary,
                                      reason,
                                    },
                                  }));
                                },
                              });
                            } else {
                              setIsDoorFramesLocked(true);
                              updateActiveTmContracts({ isDoorFramesLocked: true });
                            }
                          }}
                          className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded font-medium transition-colors ${
                            isDoorFramesLocked
                              ? "text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30"
                              : "text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30"
                          }`}
                        >
                          {isDoorFramesLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                          {isDoorFramesLocked ? "Locked (Pre-allocated)" : "Unlocked (Overridden)"}
                        </button>
                      )}
                    </div>
                  </div>

                  {expandedContracts.doorframes && (
                    <div className="p-4 pt-3 space-y-4 border-t border-border/40">
                      {/* Contracts List (Each with Full Contract Details & Parameters) */}
                      {(newRfqDoorFramesAllocations.length > 0
                        ? newRfqDoorFramesAllocations
                        : [{
                            id: "df-fallback",
                            supplierName: newRfqDoorFramesProvider,
                            contractId: newRfqDoorFramesContract,
                            allocatedQty: newRfqDoorFrames,
                            portOfEntry: newRfqDoorFramesPortOfEntry,
                            exchangeRate: newRfqDoorFramesExchangeRate,
                            logisticCost: newRfqDoorFramesLogisticCost,
                            incoterm: newRfqDoorFramesIncoterm,
                            handlingFeeRate: newRfqDoorFramesHandlingFeeRate,
                            antiDumping: newRfqDoorFramesAntiDumping,
                            tariff: newRfqDoorFramesTariff,
                          }]
                      ).map((alloc, idx, arr) => {
                        const rowContracts = doorFramesContractsDB.filter(
                          (c) => c.status === "active" && (alloc.supplierName ? c.supplierName === alloc.supplierName : true)
                        );
                        const contractDetails = doorFramesContractsDB.find(
                          (c: any) => c.id === alloc.contractId || c.contractName === alloc.contractId
                        );
                        const rawBase = Number(contractDetails?.currencies?.[0]?.basePrice) || 0;
                        const pricePerSet = rawBase > 0 ? rawBase : doorFramePricePerSet;
                        const surcharges = contractDetails?.surcharges?.reduce((acc: number, s: any) => acc + (Number(s.amount) || 0), 0) || 0;
                        const logistic = alloc.logisticCost !== undefined ? alloc.logisticCost : (Number(newRfqDoorFramesLogisticCost) || 0);
                        const qty = Number(alloc.allocatedQty) || (arr.length === 1 ? newRfqDoorFrames : 0);
                        const subtotal = Math.round(qty * (pricePerSet + surcharges + logistic));

                        return (
                          <div key={alloc.id || idx} className="p-3.5 rounded-xl bg-card/60 border border-border/70 space-y-3.5">
                            {/* Contract Block Header */}
                            <div className="flex items-center justify-between pb-2 border-b border-border/40">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-primary uppercase flex items-center gap-1.5">
                                  <DoorClosed className="h-4 w-4 text-primary" />
                                  {idx === 0 ? "1. Primary Door Frames Contract" : `Additional Door Frames Contract #${idx + 1}`}
                                </span>
                                {contractDetails && (
                                  <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                                    {contractDetails.contractName || contractDetails.id} • {alloc.supplierName}
                                  </Badge>
                                )}
                              </div>
                              {arr.length > 1 && !isDoorFramesLocked && (
                                <button
                                  type="button"
                                  onClick={() => removeDoorFramesAllocation(alloc.id)}
                                  className="text-muted-foreground hover:text-destructive transition-colors p-1 flex items-center gap-1 text-xs"
                                  title="Remove Contract"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span className="text-[11px] hidden sm:inline">Remove</span>
                                </button>
                              )}
                            </div>

                            {/* Selectors Row: Supplier & Contract Reference (NO Allocated Quantity column) */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Supplier</span>
                                <select
                                  required
                                  disabled={isDoorFramesLocked && !!newRfqProjectName}
                                  value={alloc.supplierName}
                                  onChange={(e) => {
                                    updateDoorFramesAllocation(alloc.id, {
                                      supplierName: e.target.value,
                                      contractId: "",
                                    });
                                  }}
                                  className="w-full h-8 text-xs bg-background rounded border border-border text-foreground px-2 disabled:opacity-60 disabled:bg-muted/40 font-medium"
                                >
                                  <option value="">-- Select Supplier --</option>
                                  {doorFramesProvidersDB.map((p) => (
                                    <option key={p} value={p}>
                                      {p}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <span className="text-[11px] font-medium text-muted-foreground">Contract Reference</span>
                                <select
                                  required
                                  disabled={isDoorFramesLocked && !!newRfqProjectName}
                                  value={alloc.contractId}
                                  onChange={(e) => {
                                    updateDoorFramesAllocation(alloc.id, { contractId: e.target.value });
                                  }}
                                  className="w-full h-8 text-xs bg-background rounded border border-border text-foreground px-2 disabled:opacity-60 disabled:bg-muted/40 font-mono"
                                >
                                  <option value="">-- Select Contract --</option>
                                  {rowContracts.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.contractName || c.id}
                                    </option>
                                  ))}
                                  <option value="SPOT">SPOT Order</option>
                                </select>
                              </div>
                            </div>

                            {/* DOOR FRAMES CONTRACT DETAILS (real negotiated data from the frame agreement) */}
                            <div className="pt-2 border-t border-border/50 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">Contract Details</span>
                                <span className="text-[10px] text-muted-foreground">Source: Door Frames Buyer module</span>
                              </div>

                              {!contractDetails ? (
                                <div className="p-3 rounded-lg border border-dashed border-border/80 bg-muted/20 text-center text-[11.5px] text-muted-foreground">
                                  Select a Contract Reference above to load negotiated base conditions, prices, allowed manufacturers, and surcharges.
                                </div>
                              ) : (
                                <div className="space-y-3">
                                  {/* 1. General Commercial Terms */}
                                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-2.5 p-3 rounded-lg bg-muted/25 border border-border/50 text-[11px]">
                                    <SteelDetailItem label="Supplier" value={`${contractDetails.supplierName} (${contractDetails.supplierCountry || "—"})`} />
                                    <SteelDetailItem label="Contract Incoterm" value={contractDetails.incoterm || (contractDetails as any).globalIncoterm || "Defined per Tower Mfr"} />
                                    <SteelDetailItem label="Settlement Currency" value={(contractDetails as any).primaryCurrency || contractDetails.currencies?.[0]?.currency || "EUR"} />
                                    <SteelDetailItem label="Destination Port" value={(contractDetails as any).portOfDestination || "As per project order"} />
                                    <SteelDetailItem
                                      label="Contracted Volume"
                                      value={
                                        contractDetails.targetVolumeSets
                                          ? `${Number(contractDetails.targetVolumeSets).toLocaleString()} sets`
                                          : (contractDetails.targetVolumeKg ? `${Math.round(Number(contractDetails.targetVolumeKg) / 1000).toLocaleString()} t` : "—")
                                      }
                                    />
                                    <SteelDetailItem
                                      label="Consumed Volume"
                                      value={
                                        contractDetails.consumedVolumeSets
                                          ? `${Number(contractDetails.consumedVolumeSets).toLocaleString()} sets`
                                          : (contractDetails.consumedVolumeKg ? `${Math.round(Number(contractDetails.consumedVolumeKg) / 1000).toLocaleString()} t` : "0 sets")
                                      }
                                    />
                                    <SteelDetailItem
                                      label="Available Balance"
                                      value={
                                        contractDetails.targetVolumeSets
                                          ? `${Math.max(0, (contractDetails.targetVolumeSets || 0) - (contractDetails.consumedVolumeSets || 0)).toLocaleString()} sets`
                                          : (contractDetails.targetVolumeKg ? `${Math.max(0, Math.round(((contractDetails.targetVolumeKg || 0) - (contractDetails.consumedVolumeKg || 0)) / 1000)).toLocaleString()} t` : "0 sets")
                                      }
                                    />
                                    <SteelDetailItem label="Order Cut-Off" value={contractDetails.orderCutOffDate ? (isNaN(Number(contractDetails.orderCutOffDate)) ? String(contractDetails.orderCutOffDate) : `${contractDetails.orderCutOffDate} wks`) : "—"} />
                                  </div>

                                  {/* 2. Base Conditions & Prices */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                                      <span>Base Conditions & Negotiated Prices</span>
                                      <span className="text-[10px] text-muted-foreground">{contractDetails.currencies?.length || 0} items</span>
                                    </div>
                                    {contractDetails.currencies && contractDetails.currencies.length > 0 ? (
                                      <div className="rounded-lg border border-border/50 overflow-hidden text-[11.5px]">
                                        <table className="w-full text-left">
                                          <thead className="bg-muted/40 text-[10.5px] text-muted-foreground uppercase border-b border-border/50">
                                            <tr>
                                              <th className="px-3 py-1.5 font-medium">Item / Price Type</th>
                                              <th className="px-3 py-1.5 font-medium">Rate / Unit Price</th>
                                              <th className="px-3 py-1.5 font-medium">Conditions / Specification</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/40">
                                            {contractDetails.currencies.map((p: any, cIdx: number) => {
                                              const unit = "set";
                                              return (
                                                <tr key={cIdx} className="hover:bg-muted/15 transition-colors">
                                                  <td className="px-3 py-1.5 font-semibold text-foreground flex items-center gap-2">
                                                    <span>{p.type || "Base Price"}</span>
                                                    {p.tierLabel && (
                                                      <Badge variant="outline" className="text-[9.5px] font-mono bg-muted/30">
                                                        {p.tierLabel}
                                                      </Badge>
                                                    )}
                                                  </td>
                                                  <td className="px-3 py-1.5 font-mono font-bold text-foreground">
                                                    {p.currency || "EUR"} {(Number(p.basePrice) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} / {unit}
                                                  </td>
                                                  <td className="px-3 py-1.5 text-muted-foreground">
                                                    {p.conditions || "Standard Base Condition"}
                                                  </td>
                                                </tr>
                                              );
                                            })}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded border border-border/40 bg-muted/10 text-[11px] text-muted-foreground">
                                        No specific price items registered for this contract.
                                      </div>
                                    )}
                                  </div>

                                  {/* 3. Surcharges */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                                      <span>Commercial Surcharges</span>
                                      <span className="text-[10px] text-muted-foreground">{contractDetails.surcharges?.length || 0} items</span>
                                    </div>
                                    {contractDetails.surcharges && contractDetails.surcharges.length > 0 ? (
                                      <div className="rounded-lg border border-border/50 overflow-hidden text-[11.5px]">
                                        <table className="w-full text-left">
                                          <thead className="bg-muted/40 text-[10.5px] text-muted-foreground uppercase border-b border-border/50">
                                            <tr>
                                              <th className="px-3 py-1.5 font-medium">Surcharge Concept</th>
                                              <th className="px-3 py-1.5 font-medium">Amount</th>
                                              <th className="px-3 py-1.5 font-medium">Description / Applied Rule</th>
                                              <th className="px-3 py-1.5 font-medium">Type</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-border/40">
                                            {contractDetails.surcharges.map((s: any, sIdx: number) => (
                                              <tr key={sIdx} className="hover:bg-muted/15 transition-colors">
                                                <td className="px-3 py-1.5 font-semibold text-foreground capitalize">{s.type}</td>
                                                <td className="px-3 py-1.5 font-mono font-bold text-amber-500">
                                                  +{s.currency || "EUR"} {(Number(s.amount) || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} / set
                                                </td>
                                                <td className="px-3 py-1.5 text-muted-foreground">{s.description || "—"}</td>
                                                <td className="px-3 py-1.5 text-muted-foreground">
                                                  {s.isIndexed ? `Indexed (${s.indexSource || s.formula || "Market Index"})` : "Fixed"}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded border border-border/40 bg-muted/10 text-[11px] text-muted-foreground">
                                        No additional surcharges registered in this frame agreement.
                                      </div>
                                    )}
                                  </div>

                                  {/* 5. Door Frame Technical Specifications */}
                                  <div className="p-2.5 rounded-lg bg-muted/15 border border-border/40 text-[11px] space-y-1.5">
                                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                                      Door Frame Technical Scope &amp; Quality Specifications
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10.5px]">
                                      <div>Design Class: <strong className="text-foreground">{contractDetails.diameterClass || "Reinforced Tower Base Shell"}</strong></div>
                                      <div>Component Scope: <strong className="text-foreground">Fabricated &amp; Machined Door Frame</strong></div>
                                      <div>Standards: <strong className="text-foreground">EN 10025 / ISO 12944</strong></div>
                                    </div>
                                  </div>

                                  {contractDetails.additionalConditions && (
                                    <div className="text-[10.5px] text-muted-foreground bg-muted/10 p-2 rounded border border-border/40">
                                      <strong>Additional Conditions:</strong> {contractDetails.additionalConditions}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* ADDITIONAL PARAMETERS (to be completed by Conversion) */}
                            <div className="pt-3 border-t border-border/50 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-foreground">Additional Parameters</span>
                                <span className="text-[11px] text-muted-foreground">To be completed</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3">
                                <SteelField label="Port of Entry" hint="Port of arrival for the door frame sets.">
                                  <Input
                                    type="text"
                                    value={alloc.portOfEntry ?? newRfqDoorFramesPortOfEntry}
                                    onChange={(e) => updateDoorFramesAllocation(alloc.id, { portOfEntry: e.target.value })}
                                    placeholder="e.g. Rotterdam / Bilbao Port"
                                    className="h-8 text-[13px] font-semibold"
                                  />
                                </SteelField>

                                <SteelField label="Exchange Rate" hint="Currency parity for commercial settlement.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.0001"
                                      value={alloc.exchangeRate ?? newRfqDoorFramesExchangeRate}
                                      onChange={(e) => updateDoorFramesAllocation(alloc.id, { exchangeRate: Number(e.target.value) || 1.0 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">EUR</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Logistic Cost" hint="Door frame sets freight to fabrication facility.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="1"
                                      value={alloc.logisticCost !== undefined ? alloc.logisticCost : newRfqDoorFramesLogisticCost}
                                      onChange={(e) => updateDoorFramesAllocation(alloc.id, { logisticCost: Number(e.target.value) || 0 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">€/set</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Incoterm" hint="Delivery terms for the door frame sets.">
                                  <select
                                    value={alloc.incoterm || newRfqDoorFramesIncoterm}
                                    onChange={(e) => updateDoorFramesAllocation(alloc.id, { incoterm: e.target.value })}
                                    className="h-8 text-[13px] font-semibold bg-background rounded border border-border text-foreground px-2 w-full"
                                  >
                                    <option value="FCA">FCA - Free Carrier</option>
                                    <option value="DAP">DAP - Delivered at Place</option>
                                    <option value="DDP">DDP - Delivered Duty Paid</option>
                                    <option value="CIF">CIF - Cost, Insurance &amp; Freight</option>
                                    <option value="CFR">CFR - Cost and Freight</option>
                                    <option value="FOB">FOB - Free on Board</option>
                                    <option value="EXW">EXW - Ex Works</option>
                                  </select>
                                </SteelField>

                                <SteelField label="Handling Fee (%)" hint="Nordex commercial management fee.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      value={Number(((alloc.handlingFeeRate !== undefined ? alloc.handlingFeeRate : newRfqDoorFramesHandlingFeeRate) * 100).toFixed(1))}
                                      onChange={(e) => updateDoorFramesAllocation(alloc.id, { handlingFeeRate: (Number(e.target.value) || 0) / 100 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-8"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">%</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Anti-Dumping (%)" hint="Applicable anti-dumping import duty.">
                                  <div className="relative flex items-center">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      value={Number(((alloc.antiDumping !== undefined ? alloc.antiDumping : newRfqDoorFramesAntiDumping) * 100).toFixed(1))}
                                      onChange={(e) => updateDoorFramesAllocation(alloc.id, { antiDumping: (Number(e.target.value) || 0) / 100 })}
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-8"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">%</span>
                                  </div>
                                </SteelField>

                                <SteelField label="Tariff" hint="Customs import tariff.">
                                  <Input
                                    type="text"
                                    value={alloc.tariff ?? newRfqDoorFramesTariff}
                                    onChange={(e) => updateDoorFramesAllocation(alloc.id, { tariff: e.target.value })}
                                    placeholder="e.g. 0.0% or 14.9%"
                                    className="h-8 text-[13px] font-semibold tabular-nums"
                                  />
                                </SteelField>

                                <SteelField
                                  label="Quantity"
                                  hint={
                                    idx === 0 && arr.length === 1
                                      ? (newRfqDoorFrames > 0
                                          ? `${newRfqDoorFrames} door frame sets`
                                          : "Demand in door frame sets (allows decimals e.g. 1.2 or 1.8)")
                                      : "Allocated quantity for this contract in sets"
                                  }
                                >
                                  <div className="relative flex items-center">
                                    <Input
                                      type="text"
                                      inputMode="decimal"
                                      value={alloc.allocatedQty !== undefined && alloc.allocatedQty !== 0 ? String(alloc.allocatedQty) : (arr.length === 1 && newRfqDoorFrames > 0 ? (newRfqDoorFramesStr || String(newRfqDoorFrames)) : (alloc.allocatedQty || ""))}
                                      onChange={(e) => {
                                        const raw = e.target.value.replace(/,/g, ".");
                                        if (raw === "" || /^\d*\.?\d*$/.test(raw)) {
                                          const parsed = parseFloat(raw);
                                          const val = isNaN(parsed) ? 0 : Math.max(0, parsed);
                                          updateDoorFramesAllocation(alloc.id, { allocatedQty: val });
                                          if (idx === 0 && arr.length === 1) {
                                            setNewRfqDoorFramesStr(raw);
                                            setNewRfqDoorFrames(val);
                                            updateActiveTmContracts({ doorFramesQuantity: val });
                                            setNewRfqBOM((prev) =>
                                              prev.map((item) =>
                                                item.type === "doorframes"
                                                  ? {
                                                      ...item,
                                                      qty: val,
                                                      totalPrice: Math.round(val * (item.unitPrice || doorFramePricePerSet)),
                                                    }
                                                  : item
                                              )
                                            );
                                          }
                                        }
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === ",") {
                                          e.preventDefault();
                                        }
                                      }}
                                      placeholder="e.g. 1.2 or 1.8"
                                      className="h-8 text-[13px] font-semibold tabular-nums pr-12"
                                    />
                                    <span className="absolute right-2.5 text-[11px] text-muted-foreground pointer-events-none">sets</span>
                                  </div>
                                </SteelField>
                              </div>
                            </div>

                            {/* Estimated Contract Subtotal */}
                            <div className="flex flex-wrap items-center justify-between pt-3 border-t border-border/60 text-[11px] gap-2">
                              <div className="flex items-center gap-3 text-muted-foreground text-[10.5px]">
                                <span>
                                  Contract Base:{" "}
                                  <strong className="text-foreground">
                                    {rawBase > 0
                                      ? `${contractDetails?.currencies?.[0]?.currency || "EUR"} ${rawBase.toLocaleString("en-US", { minimumFractionDigits: 2 })} / set`
                                      : "—"}
                                  </strong>
                                </span>
                                {surcharges > 0 && (
                                  <>
                                    <span>•</span>
                                    <span>
                                      Surcharges:{" "}
                                      <strong className="text-amber-500">
                                        +{contractDetails?.currencies?.[0]?.currency || "EUR"} {surcharges.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                                      </strong>
                                    </span>
                                  </>
                                )}
                                <span>•</span>
                                <span>
                                  Logistic Cost (to TM):{" "}
                                  <strong className="text-foreground">
                                    €{Number(logistic).toFixed(0)}/set ({alloc.incoterm || newRfqDoorFramesIncoterm})
                                  </strong>
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-muted-foreground">{arr.length > 1 ? `Contract #${idx + 1} Subtotal` : "Estimated Door Frames Direct Buy"}</span>
                                <span className="text-[13px] font-semibold tabular-nums text-foreground bg-muted/40 px-2.5 py-1 rounded-md border border-border">
                                  €{subtotal.toLocaleString()}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Consolidated Quantity & Cost Summary (when more than 1 contract) */}
                      {(newRfqDoorFramesAllocations.length > 1) && (
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-lg bg-primary/5 border border-primary/20">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground font-medium">Consolidated Door Frames Quantity:</span>
                            <Badge
                              variant="outline"
                              className={`text-xs font-mono font-medium ${
                                totalAllocatedDoorFrames === newRfqDoorFrames
                                  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10"
                                  : totalAllocatedDoorFrames < newRfqDoorFrames
                                  ? "border-amber-500/40 text-amber-400 bg-amber-500/10"
                                  : "border-rose-500/40 text-rose-400 bg-rose-500/10"
                              }`}
                            >
                              {totalAllocatedDoorFrames} / {newRfqDoorFrames} sets (
                              {totalAllocatedDoorFrames === newRfqDoorFrames
                                ? "100% Covered"
                                : totalAllocatedDoorFrames < newRfqDoorFrames
                                ? `${newRfqDoorFrames - totalAllocatedDoorFrames} sets Unallocated`
                                : `Exceeds demand by ${totalAllocatedDoorFrames - newRfqDoorFrames} sets`}
                              )
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground font-medium">Total Estimated Door Frames Direct Buy:</span>
                            <span className="text-sm font-bold font-mono text-foreground bg-background px-3 py-1 rounded-md border border-border">
                              €{totalDoorFramesEstimatedCost.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Add Contract Button at the end of all contracts */}
                      <div className="flex justify-end pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (isDoorFramesLocked && !!newRfqProjectName) {
                              setOverridePrompt({
                                open: true,
                                componentType: "door_frames",
                                originalContractId: newRfqDoorFramesContract || "CTR-DEFAULT-DF",
                                pendingContractId: newRfqDoorFramesContract || "CTR-DEFAULT-DF",
                                pendingSupplier: newRfqDoorFramesProvider,
                                reason: "",
                                onConfirm: (reason) => {
                                  setIsDoorFramesLocked(false);
                                  updateActiveTmContracts({ isDoorFramesLocked: false });
                                  const originalSummary = formatContractSnapshotSummary({
                                    provider: newRfqDoorFramesProvider,
                                    contract: newRfqDoorFramesContract || "CTR-DEFAULT-DF",
                                    incoterm: newRfqDoorFramesIncoterm,
                                  });
                                  setPendingRfqOverrides((prev) => ({
                                    ...prev,
                                    door_frames: {
                                      originalSummary: prev.door_frames?.originalSummary || originalSummary,
                                      reason,
                                    },
                                  }));
                                  addDoorFramesAllocation();
                                },
                              });
                            } else {
                              addDoorFramesAllocation();
                            }
                          }}
                          className="h-8 text-xs gap-1.5 border-dashed hover:border-primary/50"
                        >
                          {isDoorFramesLocked && !!newRfqProjectName ? (
                            <>
                              <Lock className="h-3 w-3 text-amber-400" />
                              <span>Unlock to Add Contract</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3 w-3 text-primary" />
                              <span>Add Additional Contract / Supplier</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
              </div>

              {/* 4. INTERNALS ALLOCATION & BOM */}
              <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden">
                <div
                  onClick={() => toggleContractExpanded("internals")}
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {expandedContracts.internals ? (
                      <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                      <Boxes className="h-4 w-4 text-primary" /> 4. Tower Internals
                    </span>
                    {newRfqQty > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/25">
                        Demand: {newRfqQty} WTG lots
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                      {internalsBreakdownSummary.componentCount} Components
                    </Badge>
                    {internalsBreakdownSummary.totalPerTower > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-mono font-bold bg-primary/10 text-primary border border-primary/25">
                        €{internalsBreakdownSummary.totalPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tower
                      </Badge>
                    )}
                    {internalsBreakdownSummary.deviationCount > 0 && (
                      <Badge variant="outline" className="text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40">
                        {internalsBreakdownSummary.deviationCount} TM Price {internalsBreakdownSummary.deviationCount === 1 ? "Deviation" : "Deviations"}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {newRfqProjectName && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isInternalsLocked) {
                                setOverridePrompt({
                                  open: true,
                                  componentType: "internals",
                                  originalContractId:
                                    newRfqInternalsAllocations[0]?.contractId || "CTR-DEFAULT-INT",
                                  pendingContractId: "MULTIPLE-PACKAGES",
                                  pendingSupplier:
                                    newRfqInternalsAllocations[0]?.supplierName || "Default",
                                  reason: "",
                                  onConfirm: (reason) => {
                                    setIsInternalsLocked(false);
                                    updateActiveTmContracts({ isInternalsLocked: false });
                                    const originalSummary = formatContractSnapshotSummary({
                                      provider: newRfqInternalsAllocations[0]?.supplierName || newRfqInternalsProvider,
                                      contract: newRfqInternalsAllocations[0]?.contractId || newRfqInternalsContract || "CTR-DEFAULT-INT",
                                    });
                                    setPendingRfqOverrides((prev) => ({
                                      ...prev,
                                      internals: {
                                        originalSummary: prev.internals?.originalSummary || originalSummary,
                                        reason,
                                      },
                                    }));
                                  },
                                });
                              } else {
                                setIsInternalsLocked(true);
                                updateActiveTmContracts({ isInternalsLocked: true });
                              }
                            }}
                            className={`flex items-center gap-1.5 text-xs px-2 py-1 rounded font-medium transition-colors ${
                              isInternalsLocked
                                ? "text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30"
                                : "text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30"
                            }`}
                          >
                            {isInternalsLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                            {isInternalsLocked ? "Locked" : "Unlocked"}
                          </button>
                        )}
                      </div>
                    </div>

                  {expandedContracts.internals && (
                    <div className="p-4 pt-3 space-y-4 border-t border-border/40">
                      {/* Tower Internals Component & Supplier Cost Breakdown Table */}
                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                              Tower Internals Breakdown (Nordex Price vs. Tower Manufacturer Price)
                            </h4>
                            <p className="text-[11px] text-muted-foreground">
                              Direct-buy components from Internals Price Lists with full price traceability against any Tower Manufacturer deviation.
                            </p>
                          </div>
                          {(!isInternalsLocked || normalizedNewRfqInternals.length === 0) &&
                            newRfqModel &&
                            Array.isArray(internalsPricelistsDB) &&
                            internalsPricelistsDB.length > 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const activeTmName = activeContractTm || newRfqManufacturers[0] || null;
                                  const activeTmObj = activeTmName
                                    ? manufacturers.find((m) => m.name === activeTmName)
                                    : null;
                                  const activeProjObj = projectsDB.find((p) => p.name === newRfqProjectName);
                                  const refreshed = resolveTowerInternalsForRfq({
                                    towerModel: newRfqModel,
                                    towerQty: newRfqQty || 1,
                                    towerManufacturer: activeTmName,
                                    towerManufacturerCountry: activeTmObj?.country || null,
                                    projectCountry:
                                      activeProjObj?.installationCountry || activeProjObj?.country || null,
                                    pricelists: internalsPricelistsDB as unknown as CatalogPricelistOption[],
                                    logisticsAgreements:
                                      (internalsLogisticsDB || []) as unknown as CatalogLogisticsAgreement[],
                                  }) as InternalsAllocation[];
                                  setNewRfqInternalsAllocations(refreshed);
                                  updateActiveTmContracts({ internalsAllocations: refreshed });
                                  toast.success("Tower Internals refreshed from active Price Lists & Logistics Agreements.");
                                }}
                                className="h-7 text-xs text-primary border-border hover:bg-muted/50 shrink-0"
                              >
                                <RefreshCw className="h-3 w-3 mr-1" /> Refresh from Price Lists
                              </Button>
                            )}
                        </div>

                        {normalizedNewRfqInternals.length > 0 ? (
                          <div className="border border-border rounded-xl overflow-hidden bg-card/40">
                            <div className="overflow-x-auto">
                              <Table>
                                <TableHeader className="bg-primary/[0.06]">
                                  <TableRow className="h-8">
                                    <TableHead className="text-[11px] font-semibold pl-4 text-primary uppercase tracking-wider">
                                      Component
                                    </TableHead>
                                    <TableHead className="text-[11px] font-semibold text-foreground uppercase tracking-wider">
                                      Supplier
                                    </TableHead>
                                    <TableHead className="text-[11px] font-semibold text-center w-20 text-foreground">
                                      Incoterm
                                    </TableHead>
                                    <TableHead className="text-[11px] font-semibold text-right w-32 text-foreground">
                                      Nordex Price (€/tower)
                                    </TableHead>
                                    <TableHead className="text-[11px] font-semibold text-right w-40 text-foreground">
                                      TM Price (€/tower)
                                    </TableHead>
                                    <TableHead className="text-[11px] font-semibold text-right w-28 text-foreground">
                                      Logistics (€/tower)
                                    </TableHead>
                                    <TableHead className="text-[11px] font-semibold text-right w-32 text-foreground">
                                      Unit Cost (€/tower)
                                    </TableHead>
                                    <TableHead className="text-[11px] font-semibold text-right pr-4 w-36 text-foreground">
                                      Total (×{newRfqQty || 1} WTG)
                                    </TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {normalizedNewRfqInternals.map((row) => {
                                    const rowProjectTotal = row.unitCostEur * (newRfqQty || 1);
                                    return (
                                      <TableRow
                                        key={row.key}
                                        className={`h-9 border-b border-border/50 hover:bg-primary/[0.04] ${
                                          row.hasPriceDeviation
                                            ? "bg-amber-500/[0.06]"
                                            : "even:bg-muted/20"
                                        }`}
                                      >
                                        <TableCell className="py-1.5 pl-4 align-middle">
                                          <div className="font-semibold text-xs text-foreground">
                                            {row.component}
                                          </div>
                                          {row.specsSummary && (
                                            <div className="text-[10px] text-muted-foreground mt-0.5">
                                              {row.specsSummary}
                                            </div>
                                          )}
                                        </TableCell>
                                        <TableCell className="py-1.5 text-xs align-middle">
                                          {row.supplierName !== "—" ? (
                                            <span className="font-semibold text-primary">
                                              {row.supplierName}
                                            </span>
                                          ) : (
                                            <span className="text-muted-foreground/60">—</span>
                                          )}
                                        </TableCell>
                                        <TableCell className="py-1.5 text-center align-middle">
                                          {row.incoterm !== "—" ? (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-primary/10 text-primary">
                                              {row.incoterm}
                                            </span>
                                          ) : (
                                            <span className="text-muted-foreground/50 text-xs">—</span>
                                          )}
                                        </TableCell>
                                        <TableCell className="py-1.5 text-right font-mono text-xs align-middle text-foreground">
                                          {row.nordexPriceEur > 0
                                            ? `€${row.nordexPriceEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                            : "—"}
                                        </TableCell>
                                        <TableCell className="py-1.5 text-right text-xs align-middle">
                                          {row.towerManufacturerPriceEur !== null ? (
                                            <div className="flex flex-col items-end gap-0.5">
                                              <div className="inline-flex items-center gap-1.5 font-mono font-semibold">
                                                <span className="text-foreground">
                                                  €{row.towerManufacturerPriceEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                                {row.hasPriceDeviation && (
                                                  <span
                                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                                      row.priceDeviationEur > 0
                                                        ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                                                        : "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                                                    }`}
                                                  >
                                                    {row.priceDeviationEur > 0 ? "+" : ""}€{row.priceDeviationEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                  </span>
                                                )}
                                              </div>
                                              {row.deviationReason && (
                                                <span
                                                  className="text-[10px] text-muted-foreground italic max-w-[200px] truncate"
                                                  title={row.deviationReason}
                                                >
                                                  “{row.deviationReason}”
                                                </span>
                                              )}
                                            </div>
                                          ) : (
                                            <span className="text-muted-foreground/50 font-mono">—</span>
                                          )}
                                        </TableCell>
                                        <TableCell className="py-1.5 text-right font-mono text-xs align-middle text-muted-foreground">
                                          {row.logisticsUnitCost > 0
                                            ? `€${row.logisticsUnitCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                            : "—"}
                                        </TableCell>
                                        <TableCell className="py-1.5 text-right font-mono text-xs font-semibold align-middle">
                                          {row.hasPrice ? (
                                            <span className="text-foreground">
                                              €{row.unitCostEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                              No quote
                                            </span>
                                          )}
                                        </TableCell>
                                        <TableCell className="py-1.5 pr-4 text-right font-mono text-xs font-bold align-middle text-foreground">
                                          {row.hasPrice
                                            ? `€${rowProjectTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                            : "—"}
                                        </TableCell>
                                      </TableRow>
                                    );
                                  })}
                                  <TableRow className="h-9 bg-primary/[0.06] font-bold border-t border-border">
                                    <TableCell colSpan={3} className="py-2 pl-4 text-xs text-primary">
                                      Total Tower Internals ({internalsBreakdownSummary.pricedCount}/{internalsBreakdownSummary.componentCount} priced)
                                    </TableCell>
                                    <TableCell className="py-2 text-right font-mono text-xs text-foreground">
                                      €{internalsBreakdownSummary.totalNordexMaterialPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </TableCell>
                                    <TableCell className="py-2 text-right font-mono text-xs">
                                      {internalsBreakdownSummary.deviationCount > 0 ? (
                                        <span
                                          className={
                                            internalsBreakdownSummary.totalDeviationPerTower > 0
                                              ? "text-amber-700 dark:text-amber-400"
                                              : "text-emerald-700 dark:text-emerald-400"
                                          }
                                        >
                                          {internalsBreakdownSummary.totalDeviationPerTower > 0 ? "+" : ""}€{internalsBreakdownSummary.totalDeviationPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                      ) : (
                                        <span className="text-muted-foreground/50">—</span>
                                      )}
                                    </TableCell>
                                    <TableCell className="py-2 text-right font-mono text-xs text-foreground">
                                      €{internalsBreakdownSummary.totalLogisticsPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </TableCell>
                                    <TableCell className="py-2 text-right font-mono text-xs text-primary">
                                      €{internalsBreakdownSummary.totalPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </TableCell>
                                    <TableCell className="py-2 pr-4 text-right font-mono text-xs text-primary">
                                      €{internalsBreakdownSummary.totalForProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </TableCell>
                                  </TableRow>
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        ) : (
                          <div className="p-4 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">
                            No Tower Internals components loaded for this RFQ yet.
                          </div>
                        )}
                      </div>

                    {/* CONSOLIDATED DIRECT BUY BOM TABLE */}
                    <div className="space-y-3 pt-3 border-t border-border/60">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                            Extra BOM Scope (Manual Additions)
                          </h4>
                          <p className="text-[11px] text-muted-foreground">
                            Optional extra items added on top of the standard Tower Internals breakdown above.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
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
                                  qty: newRfqQty || 1,
                                  type: "extra",
                                  unitPrice: 0,
                                  totalPrice: 0,
                                  currency: "EUR",
                                },
                              ])
                            }
                            className="h-7 text-xs text-primary border-border hover:bg-muted/50"
                          >
                            <Plus className="h-3 w-3 mr-1" /> Add Component
                          </Button>
                          <Badge variant="outline" className="text-xs font-mono font-bold bg-primary/10 text-primary border-primary/25">
                            Internals Total: €{internalsBreakdownSummary.grandTotalWithExtra.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </Badge>
                        </div>
                      </div>

                      <div className="border border-border rounded-xl overflow-hidden bg-card/40">
                        <Table>
                          <TableHeader className="bg-muted/50">
                            <TableRow className="h-8">
                              <TableHead className="text-xs font-semibold pl-4">Component</TableHead>
                              <TableHead className="text-xs font-semibold text-center w-24">Qty</TableHead>
                              <TableHead className="text-xs font-semibold text-right w-36">Unit Price (€)</TableHead>
                              <TableHead className="text-xs font-semibold text-right w-36">Total (€)</TableHead>
                              <TableHead className="w-10"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {newRfqBOM.map((item, idx) => (
                              <TableRow key={item.id} className="h-8 border-b border-border/50 hover:bg-muted/20">
                                <TableCell className="p-1 pl-4">
                                  <Input
                                    list="internals-mfr-catalog-options"
                                    value={item.name}
                                    placeholder="Component name..."
                                    onChange={(e) => {
                                      const updated = [...newRfqBOM];
                                      updated[idx].name = e.target.value;
                                      setNewRfqBOM(updated);
                                    }}
                                    className="h-7 text-xs border-transparent hover:border-border focus:border-primary bg-transparent text-foreground"
                                  />
                                </TableCell>
                                <TableCell className="p-1">
                                  <Input
                                    type="number"
                                    value={item.qty || ""}
                                    onChange={(e) => {
                                      const updated = [...newRfqBOM];
                                      const q = Number(e.target.value);
                                      updated[idx].qty = q;
                                      updated[idx].totalPrice = q * (Number(updated[idx].unitPrice) || 0);
                                      setNewRfqBOM(updated);
                                    }}
                                    className="h-7 text-xs text-center border-border bg-background/50 font-mono"
                                  />
                                </TableCell>
                                <TableCell className="p-1">
                                  <Input
                                    type="number"
                                    value={item.unitPrice || ""}
                                    onChange={(e) => {
                                      const updated = [...newRfqBOM];
                                      const p = Number(e.target.value);
                                      updated[idx].unitPrice = p;
                                      updated[idx].totalPrice = p * (Number(updated[idx].qty) || 0);
                                      setNewRfqBOM(updated);
                                    }}
                                    className="h-7 text-xs text-right border-border bg-background/50 font-mono"
                                  />
                                </TableCell>
                                <TableCell className="p-1 text-right pr-4 font-mono text-xs font-bold text-foreground">
                                  €{(Number(item.totalPrice) || 0).toLocaleString()}
                                </TableCell>
                                <TableCell className="p-1 text-center">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setNewRfqBOM(newRfqBOM.filter((i) => i.id !== item.id))}
                                    className="h-6 w-6 text-red-400 hover:bg-red-400/10 rounded"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                        <datalist id="internals-mfr-catalog-options">
                          {mfrCatalogComps.map((comp: any) => (
                            <option key={comp.name} value={comp.name}>
                              {comp.name} {comp.category ? `(${comp.category})` : ""}
                            </option>
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 5. CONVERSION QUOTATION ITEMS (FABRICATION & SERVICES TO QUOTE) */}
              <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden">
                <div
                  onClick={() => toggleContractExpanded("conversion")}
                  className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {expandedContracts.conversion ? (
                      <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                      <Factory className="h-4 w-4 text-primary" /> 5. Conversion
                    </span>
                    <Badge variant="secondary" className="text-[10px] font-mono bg-primary/10 text-primary border border-primary/20 font-bold">
                      {newRfqConversionItems.length} Concepts
                    </Badge>
                    {newRfqConversionContract && (
                      <Badge variant="outline" className="text-[10px] font-mono bg-muted/40 text-muted-foreground border-border/60">
                        {newRfqConversionContract === "SPOT" ? "SPOT Order (FCA Market Rate)" : newRfqConversionContract}
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10">
                      FCA (Workshop Gate)
                    </Badge>
                  </div>
                </div>

                {expandedContracts.conversion && (
                  <div className="p-4 pt-3 space-y-4 border-t border-border/40">
                    <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setNewRfqConversionItems(
                              BASE_CONVERSION_ITEMS.map((name, i) => ({
                                id: `c${i}-${Date.now()}`,
                                name,
                              }))
                            );
                          }}
                          className="h-7 text-[11px] text-muted-foreground hover:text-foreground"
                          title="Reset to 14 standard baseline items"
                        >
                          <RotateCcw className="h-3 w-3 mr-1" /> Reset Base
                        </Button>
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
                          className="h-7 text-xs text-primary border-border hover:bg-muted/50 font-medium"
                        >
                          <Plus className="h-3 w-3 mr-1" /> Add Custom Item
                        </Button>
                      </div>

                    {/* Commercial Agreement & Delivery Terms Strip */}
                    <div className="p-3.5 rounded-lg bg-muted/40 border border-border/60 text-xs space-y-3">
                      <div className="flex items-center justify-between text-[11px] font-bold text-foreground">
                        <span className="flex items-center gap-1.5 text-primary">
                          <ClipboardCheck className="h-3.5 w-3.5" /> Commercial Agreement & Delivery Terms
                        </span>
                        <Badge variant="outline" className="text-[10px] bg-background font-mono font-semibold">
                          Strictly FCA (Workshop Gate)
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* Contract Reference / CRA */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-foreground flex items-center justify-between">
                            <span>Conversion Agreement (CRA / Commercial Rate Agreement)</span>
                            <span className="text-[10px] text-muted-foreground font-normal">Reference or SPOT</span>
                          </label>
                          <select
                            value={newRfqConversionContract}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNewRfqConversionContract(val);
                              updateActiveTmContracts({ conversionContract: val });
                            }}
                            className="w-full h-8 text-xs bg-background rounded border border-border text-foreground px-2 font-mono font-medium focus:ring-1 focus:ring-primary"
                          >
                            <option value="SPOT">SPOT Order (No Framework Agreement - 100% FCA Market Rate)</option>
                            <optgroup label="Multi-Year Framework Conversion Rate Agreements (CRA)">
                              {CRA_FRAMEWORK_OPTIONS.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                          <p className="text-[10px] text-muted-foreground">
                            {newRfqConversionContract && newRfqConversionContract !== "SPOT" ? (
                              <span className="text-purple-600 dark:text-purple-400 font-medium">
                                ✓ Framework CRA active: 100% of conversion items will reference contractual unit rates.
                              </span>
                            ) : (
                              <span>
                                ⚡ SPOT RFQ: 100% pre-filled from fabricator's historical quote baseline (&lt;12m) as reference.
                              </span>
                            )}
                          </p>
                        </div>

                        {/* Delivery Incoterm */}
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-foreground flex items-center justify-between">
                            <span>Delivery Incoterm (Standard Fabricator Scope)</span>
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">100% In-Scope</span>
                          </label>
                          <div className="h-8 px-2.5 rounded border border-border bg-background flex items-center justify-between font-mono text-xs text-foreground">
                            <span className="font-bold flex items-center gap-1.5">
                              <Truck className="h-3.5 w-3.5 text-muted-foreground" />
                              FCA — Free Carrier (Fabrication Plant Gate)
                            </span>
                            <Badge variant="outline" className="text-[9.5px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                              Transport Excluded
                            </Badge>
                          </div>
                          <p className="text-[10px] text-muted-foreground">
                            Suppliers do not cost transport; country of destination is irrelevant to conversion rates. Heavy road/ocean transport is handled separately by Nordex Logistics.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="border border-border rounded-xl overflow-hidden bg-card/40">
                      <Table>
                        <TableHeader className="bg-muted/50">
                          <TableRow className="h-8">
                            <TableHead className="text-xs font-semibold pl-4 w-12 text-center">#</TableHead>
                            <TableHead className="text-xs font-semibold">Conversion Concept / Fabrication Activity to Quote</TableHead>
                            <TableHead className="w-12 text-center"></TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {newRfqConversionItems.length === 0 && (
                            <TableRow className="h-12 border-b border-border/50">
                              <TableCell colSpan={3} className="text-center text-xs text-muted-foreground">
                                No items in the list. Click "Reset Base" to load the standard 14 concepts or "Add Custom Item".
                              </TableCell>
                            </TableRow>
                          )}
                          {newRfqConversionItems.map((item, idx) => (
                            <TableRow key={item.id} className="h-8 border-b border-border/50 hover:bg-muted/20">
                              <TableCell className="p-1 pl-4 text-center font-mono text-[10px] text-muted-foreground">
                                {idx + 1}
                              </TableCell>
                              <TableCell className="p-1">
                                <Input
                                  value={item.name}
                                  onChange={(e) => {
                                    const updated = [...newRfqConversionItems];
                                    updated[idx].name = e.target.value;
                                    setNewRfqConversionItems(updated);
                                  }}
                                  placeholder="Concept / activity name to quote (e.g. Labour: Rolling, Welding...)"
                                  className="h-7 text-xs border-transparent hover:border-border focus:border-primary bg-transparent text-foreground"
                                />
                              </TableCell>
                              <TableCell className="p-1 text-center pr-2">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    setNewRfqConversionItems(newRfqConversionItems.filter((c) => c.id !== item.id))
                                  }
                                  className="h-6 w-6 text-red-400 hover:bg-red-400/10 rounded"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

              {/* TAB 4: CAPA PLANNING & PRODUCTION SCHEDULE */}
              <TabsContent value="schedule" className="flex-1 min-h-0 overflow-y-auto p-6 m-0 space-y-6">
                {/* Header Banner */}
                <div className="rounded-2xl border border-indigo-500/20 bg-linear-to-r from-indigo-500/10 via-purple-500/5 to-transparent p-5 space-y-2 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
                        <Calendar className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-foreground">
                          Capacity Planning Production Schedule
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Planned manufacturing timeline, first ex-works date, and weekly section capacity extracted from central Capacity Planning.
                        </p>
                      </div>
                    </div>
                    {capaSchedule ? (
                      <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-xs py-1 px-3">
                        ✓ Synchronized with Capacity Planning
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs py-1 px-3 text-muted-foreground border-border">
                        {isLoadingCapaSchedule ? "Checking Capacity Model..." : "No Central Schedule Linked"}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Manufacturer Selector Bar & Split Allocation Controls (Step 2 Fabricators) */}
                {newRfqManufacturers.length > 0 && (
                  <div className="space-y-3 bg-muted/40 p-3.5 rounded-xl border border-border">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Factory className="h-4 w-4 text-primary" />
                        <span className="text-xs font-semibold text-foreground">
                          Fabricator Delivery Schedule ({newRfqManufacturers.length} selected):
                        </span>
                      </div>

                      {newRfqManufacturers.length > 1 && (
                        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-background border border-border text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleSwitchCapaAllocationMode("competitive")}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                              capaAllocationMode === "competitive"
                                ? "bg-primary text-primary-foreground shadow-2xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            100% Full Scope (Competitive)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSwitchCapaAllocationMode("split")}
                            className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                              capaAllocationMode === "split"
                                ? "bg-indigo-600 text-white shadow-2xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Split Project Volume ({totalCapaProjectWtg} WTG)
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Split Allocation Distribution Controls when in Split Mode */}
                    {capaAllocationMode === "split" && newRfqManufacturers.length > 1 && (() => {
                      const totalAssignedWtg = newRfqManufacturers.reduce(
                        (sum, mName, idx) => sum + getAllocatedWtgForManufacturer(mName, idx),
                        0
                      );
                      const totalProjectSections = Math.round(
                        Number(capaSchedule?.totalSections) || totalCapaProjectWtg * defaultSectionsPerTower
                      );
                      const totalAssignedSections = newRfqManufacturers.reduce((sum, mName, idx) => {
                        const mSched = getEffectiveScheduleForManufacturer(mName, idx);
                        const wtg = getAllocatedWtgForManufacturer(mName, idx);
                        return sum + Math.round(mSched?.totalSections ?? wtg * defaultSectionsPerTower);
                      }, 0);
                      const isBalanced = totalAssignedWtg === totalCapaProjectWtg;
                      return (
                        <div className="p-3 rounded-xl bg-background/90 border border-indigo-500/30 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="bg-indigo-500/10 text-indigo-400 border-indigo-500/30 text-[10px] font-bold">
                                Multi-Vendor Split
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                Assign how many WTG (and sections) each fabricator will manufacture:
                              </span>
                            </div>
                            <span
                              className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md border ${
                                isBalanced
                                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                                  : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              }`}
                            >
                              Allocated: {totalAssignedWtg} / {totalCapaProjectWtg} WTG ({totalAssignedSections} / {totalProjectSections} sections)
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {newRfqManufacturers.map((mName, idx) => {
                              const allocWtg = getAllocatedWtgForManufacturer(mName, idx);
                              const mSched = getEffectiveScheduleForManufacturer(mName, idx);
                              const allocSections = Math.round(mSched?.totalSections ?? allocWtg * defaultSectionsPerTower);
                              const sharePct = totalCapaProjectWtg > 0 ? Math.round((allocWtg / totalCapaProjectWtg) * 100) : 0;
                              const isSelected = currentDeliveryTm === mName;
                              return (
                                <div
                                  key={mName}
                                  onClick={() => setActiveDeliveryTm(mName)}
                                  className={`p-2.5 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                    isSelected
                                      ? "border-indigo-500/60 bg-indigo-500/10"
                                      : "border-border bg-card/60 hover:bg-muted/40"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-foreground truncate">{mName}</div>
                                    <div className="text-[10px] text-muted-foreground font-mono">
                                      {allocSections} sections • {sharePct}% share
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                    <input
                                      type="number"
                                      min={0}
                                      max={totalCapaProjectWtg}
                                      value={allocWtg}
                                      onChange={(e) => handleUpdateSplitWtg(mName, Number(e.target.value) || 0)}
                                      className="w-14 h-7 rounded-md border border-border bg-background px-2 text-center font-mono text-xs font-bold text-foreground focus:border-indigo-500 focus:outline-hidden"
                                    />
                                    <span className="text-[10px] font-semibold text-muted-foreground">WTG</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {newRfqManufacturers.map((mName, idx) => {
                          const isActive = currentDeliveryTm === mName;
                          const isCustomized = Boolean(deliverySchedulesByManufacturer[mName]);
                          const mSchedule = getEffectiveScheduleForManufacturer(mName, idx);
                          const mWtg = Math.round((mSchedule?.totalWtg ?? getAllocatedWtgForManufacturer(mName, idx)) * 10) / 10;
                          const mSec = Math.round(mSchedule?.totalSections ?? mWtg * defaultSectionsPerTower);
                          return (
                            <Button
                              key={mName}
                              type="button"
                              size="sm"
                              variant={isActive ? "default" : "outline"}
                              onClick={() => setActiveDeliveryTm(mName)}
                              className={`h-7 px-3 text-xs font-semibold gap-1.5 ${
                                isActive ? "shadow-xs" : "bg-card hover:bg-muted"
                              }`}
                            >
                              <Factory className="h-3 w-3" />
                              <span>{mName}</span>
                              <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${isActive ? "bg-black/20 text-white" : "bg-muted text-muted-foreground"}`}>
                                {mWtg} WTG ({mSec}s)
                              </span>
                              {isCustomized && (
                                <Badge className="ml-0.5 h-3.5 px-1 text-[8px] bg-primary/20 text-primary border-0 font-mono">
                                  Custom
                                </Badge>
                              )}
                            </Button>
                          );
                        })}
                      </div>
                      {deliverySchedulesByManufacturer[currentDeliveryTm] && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleResetToCapaBaseline(currentDeliveryTm)}
                          className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1"
                          title="Reset this manufacturer's schedule to central Capa Planning baseline"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reset to Capa</span>
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {/* Key Schedule Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                  {/* Tower Manufacturer */}
                  <div className="p-3.5 rounded-xl border border-border bg-card/60 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Factory className="h-3 w-3 text-emerald-400" /> Tower Manufacturer
                    </span>
                    <div className="font-bold text-foreground text-sm truncate" title={currentDeliverySchedule?.supplierName || currentDeliveryTm}>
                      {currentDeliverySchedule?.supplierName || currentDeliveryTm}
                    </div>
                    <span className="text-[10px] text-muted-foreground">Active Fabricator</span>
                  </div>

                  {/* First EXW Date (Editable) */}
                  <div className="p-3.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                        <Calendar className="h-3 w-3" /> 1st EXW Date
                      </span>
                    </div>
                    <input
                      type="date"
                      value={currentDeliverySchedule?.firstExwDate || ""}
                      onChange={(e) => handleShiftFirstExw(e.target.value)}
                      className="w-full bg-background/90 border border-indigo-500/40 focus:border-indigo-400 rounded-md px-2 py-0.5 text-xs font-mono font-bold text-foreground focus:outline-hidden"
                    />
                    <span className="text-[9.5px] text-muted-foreground block truncate">
                      Shifts all manufacturing weeks
                    </span>
                  </div>

                  {/* Tower Model & Sections */}
                  <div className="p-3.5 rounded-xl border border-border bg-card/60 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Layers className="h-3 w-3 text-blue-400" /> Tower Spec
                    </span>
                    <div className="font-bold text-foreground text-sm truncate" title={currentDeliverySchedule?.towerModel || selectedProject?.model || "—"}>
                      {currentDeliverySchedule?.towerModel || selectedProject?.model || "—"}
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {currentDeliverySchedule?.lines && currentDeliverySchedule.lines.length > 1
                        ? `${currentDeliverySchedule.lines.length} Tower Models Consolidated`
                        : currentDeliverySchedule?.sectionsPerTower ? `${Number(Number(currentDeliverySchedule.sectionsPerTower).toFixed(2))} sections / tower` : "—"}
                    </span>
                  </div>

                  {/* Total Scope */}
                  <div className="p-3.5 rounded-xl border border-border bg-card/60 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Target className="h-3 w-3 text-primary" /> Volume Scope
                    </span>
                    <div className="font-bold text-foreground text-sm">
                      {Number(Number(currentDeliverySchedule?.totalWtg ?? newRfqQty ?? 0).toFixed(2))} WTG
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {currentDeliverySchedule?.totalSections ? `${Math.round(Number(currentDeliverySchedule.totalSections))} total sections` : "—"}
                    </span>
                  </div>

                  {/* PSP Element */}
                  <div className="p-3.5 rounded-xl border border-border bg-card/60 space-y-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Info className="h-3 w-3 text-amber-400" /> Project PSP (Col M)
                    </span>
                    <div className="font-mono font-bold text-foreground text-sm truncate" title={currentDeliverySchedule?.pspElement || "—"}>
                      {currentDeliverySchedule?.pspElement || "—"}
                    </div>
                    <span className="text-[10px] text-muted-foreground">WBS / Element Code</span>
                  </div>
                </div>

                {/* Production Calendar Timeline & Gantt Chart */}
                {currentDeliverySchedule?.weeklySchedule && currentDeliverySchedule.weeklySchedule.length > 0 && ganttData ? (
                  <div className="rounded-2xl border border-border bg-card/80 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-3">
                      <div>
                        <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                          <Clock className="h-4 w-4 text-primary" />
                          <span>Manufacturing Schedule & Gantt Diagram • {currentDeliveryTm}</span>
                        </h4>
                      </div>
                    </div>

                    {/* Consolidated Multi-Line Banner */}
                    {currentDeliverySchedule.lines && currentDeliverySchedule.lines.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2 p-3 bg-muted/40 border border-border/80 rounded-xl text-xs">
                        <span className="text-[11px] font-bold text-foreground flex items-center gap-1.5 mr-1">
                          <Layers className="h-3.5 w-3.5 text-primary" />
                          {currentDeliverySchedule.lines.length} Consolidated Production Lines:
                        </span>
                        {currentDeliverySchedule.lines.map((line, lIdx) => (
                          <Badge key={line.id || lIdx} variant="outline" className="bg-background font-mono text-[11px] py-1 px-2.5 border-border shadow-2xs">
                            <span className="font-bold text-foreground mr-1.5">{line.towerModel || `Line ${lIdx + 1}`}</span>
                            <span className="text-muted-foreground font-normal">
                              {Number(Number(line.totalWtg || 0).toFixed(2))} WTG • {Math.round(Number(line.totalSections || 0))} sections {line.firstExwDate ? `(1st EXW: ${line.firstExwDate})` : ""}
                            </span>
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* GANTT DIAGRAM VIEW (COMPACT >=20 WEEKS CW VIEW) */}
                      <div className="space-y-4">
                        {/* Scrollable Waterfall Gantt Board */}
                        <div className="overflow-x-auto border border-border rounded-xl bg-card shadow-sm">
                          <div className="w-full">
                            {/* Table Header: Left Task Column + Right Timeline (Months & CWs) */}
                            <div className="flex border-b border-border bg-muted/40">
                              {/* Sticky Left Header: Tasks & Work Packages */}
                              <div className="w-52 shrink-0 px-2.5 py-2 bg-muted/70 sticky left-0 z-20 border-r border-border flex flex-col justify-between">
                                <span className="text-[10.5px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                  <Layers className="h-3.5 w-3.5 text-primary shrink-0" /> Fabrication Lines
                                </span>
                                <span className="text-[9.5px] text-muted-foreground">
                                  Model • Sections / CW
                                </span>
                              </div>

                              {/* Timeline Header (Months & Weeks) */}
                              <div className="flex-1 flex flex-col">
                                {/* Months Row */}
                                <div
                                  className="grid border-b border-border/60"
                                  style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
                                >
                                  {ganttData.months.map((m, mIdx) => (
                                    <div
                                      key={mIdx}
                                      style={{ gridColumn: `span ${m.span} / span ${m.span}` }}
                                      className="py-1 px-1 text-center text-[10.5px] font-bold text-foreground bg-muted/30 border-r border-border/40 truncate"
                                    >
                                      {m.label}
                                    </div>
                                  ))}
                                </div>

                                {/* Calendar Weeks Sub-Header Row */}
                                <div
                                  className="grid"
                                  style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
                                >
                                  {ganttData.weeks.map((w, wIdx) => {
                                    const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;
                                    const shortDate = w.date.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit" });
                                    const fullDate = w.date.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
                                    return (
                                      <div
                                        key={wIdx}
                                        title={`Calendar Week ${w.cw} (${fullDate})`}
                                        className={`py-1 px-0.5 text-center border-r border-border/40 flex flex-col justify-center items-center ${
                                          w.isExw
                                            ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-bold"
                                            : w.isActive
                                            ? "bg-primary/5 text-foreground font-semibold"
                                            : "bg-muted/10 text-muted-foreground/60"
                                        }`}
                                      >
                                        <span className="font-mono text-[10px] block font-bold leading-none whitespace-nowrap">
                                          {cwLabel}
                                        </span>
                                        <span className="text-[8.5px] text-muted-foreground font-mono mt-0.5 block leading-none whitespace-nowrap">
                                          {shortDate}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            {/* Gantt Swimlanes by Tower Model */}
                            <div className="divide-y divide-border/60">
                              {/* Row 2+: Tower Model Swimlanes */}
                              {ganttData.towerRows.map((row) => (
                                <div
                                  key={row.id}
                                  className="flex items-stretch hover:bg-muted/15 transition-colors"
                                >
                                  {/* Left Sticky Tower Model Info */}
                                  <div className="w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 bg-card border-r border-border flex flex-col justify-center gap-1 shadow-xs">
                                    <div className="flex items-center justify-between gap-1 min-w-0">
                                      <div className="flex items-center gap-1 min-w-0">
                                        <Layers className="h-3 w-3 text-blue-400 shrink-0" />
                                        <span className="text-[11px] font-bold text-foreground truncate" title={row.towerModel}>
                                          {row.towerModel}
                                        </span>
                                      </div>
                                      {row.unallocatedSections === 0 ? (
                                        <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[8.5px] h-4 px-1 font-mono shrink-0">
                                          ✓ 100%
                                        </Badge>
                                      ) : (
                                        <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-[8.5px] h-4 px-1 font-mono shrink-0">
                                          -{row.unallocatedSections}s
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-[9.5px] text-muted-foreground truncate font-mono">
                                        {Number(Number(row.totalWtg || 0).toFixed(2))} WTG • {Math.round(row.totalSections)}/{Math.round(row.targetSections)}s
                                      </span>
                                      {row.isFirstExw && (
                                        <Badge className="bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/40 text-[8.5px] h-4 px-1 font-bold shrink-0">
                                          EXW
                                        </Badge>
                                      )}
                                    </div>
                                  </div>

                                  {/* Right Timeline Grid Track */}
                                  <div className="flex-1">
                                    <div
                                      className="grid h-full items-center py-1.5 px-0.5 relative"
                                      style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
                                    >
                                      {/* Vertical background grid guide lines */}
                                      {ganttData.weeks.map((_, colIdx) => (
                                        <div
                                          key={colIdx}
                                          className="absolute top-0 bottom-0 pointer-events-none border-r border-border/25"
                                          style={{
                                            left: `${(colIdx / ganttData.weeks.length) * 100}%`,
                                            width: `${(1 / ganttData.weeks.length) * 100}%`,
                                          }}
                                        />
                                      ))}

                                      {/* Calendar Week Cells */}
                                      {ganttData.weeks.map((w, colIdx) => {
                                        const output = row.weeklyOutputs.get(colIdx);
                                        const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;
                                        return (
                                          <div key={colIdx} className="px-0.5 relative z-1 h-full flex items-center justify-center">
                                            {output ? (
                                              <div
                                                className="w-full h-8 rounded-md bg-linear-to-r from-blue-600/90 to-indigo-600/90 text-white border border-blue-400/80 shadow-xs flex items-center justify-center px-0.5"
                                                title={`${row.towerModel} • ${cwLabel}: ${output.sections} sections (Max: ${output.sections + row.unallocatedSections})`}
                                              >
                                                <input
                                                  type="number"
                                                  min={0}
                                                  max={output.sections + row.unallocatedSections}
                                                  value={output.sections}
                                                  onChange={(e) => handleUpdateWeekSections(row.towerModel, w.dateStr, Math.max(0, parseInt(e.target.value, 10) || 0))}
                                                  className="w-full max-w-[34px] h-6 text-center bg-white/20 hover:bg-white/30 focus:bg-white/40 text-white font-mono text-[11px] font-bold rounded border border-white/30 focus:outline-hidden [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                                />
                                              </div>
                                            ) : row.unallocatedSections > 0 ? (
                                              <button
                                                type="button"
                                                onClick={() => handleUpdateWeekSections(row.towerModel, w.dateStr, Math.min(row.sectionsPerTower || 4, row.unallocatedSections))}
                                                className="w-full h-7 rounded border border-dashed border-border/40 hover:border-primary/60 hover:bg-primary/10 text-muted-foreground/30 hover:text-primary font-mono text-xs flex items-center justify-center transition-colors cursor-pointer"
                                                title={`Add ${Math.min(row.sectionsPerTower || 4, row.unallocatedSections)} sections to ${cwLabel} (${row.unallocatedSections} pending)`}
                                              >
                                                +
                                              </button>
                                            ) : (
                                              <span className="text-[10px] text-muted-foreground/30 font-mono select-none">
                                                —
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                </div>
                              ))}

                            {/* Footer Progress Ramp-up Row */}
                              <div className="flex items-stretch bg-muted/40 font-semibold border-t-2 border-border">
                                <div className="w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 bg-muted/80 border-r border-border flex items-center justify-between gap-1">
                                  <span className="text-[11px] font-bold text-foreground truncate">
                                    Cumulative (%)
                                  </span>
                                  <span className="text-[9.5px] font-mono text-muted-foreground shrink-0">
                                    {ganttData.totalPlannedSections} sec
                                  </span>
                                </div>
                                <div className="flex-1">
                                  <div
                                    className="grid h-full items-center py-1.5 px-0.5"
                                    style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
                                  >
                                    {ganttData.weeks.map((w, wIdx) => {
                                      const pct = Math.min(100, Math.round((w.cumulativeSections / ganttData.totalPlannedSections) * 100));
                                      return (
                                        <div key={wIdx} className="px-0.5 text-center space-y-1">
                                          <Progress value={pct} className="h-1.5 bg-muted" />
                                          <span className="text-[9.5px] font-mono font-bold text-foreground block">
                                            {pct}%
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-8 text-center space-y-3">
                    <div className="mx-auto w-10 h-10 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">
                        {isLoadingCapaSchedule ? "Loading Production Schedule..." : "No Production Breakdown Found"}
                      </h4>
                      <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1">
                        {isLoadingCapaSchedule
                          ? "Querying central Capa Planning database for manufacturing calendar..."
                          : "No weekly production calendar has been registered in the Capa Planning sheet for this project yet. You can still proceed to step 5 (TCO) and dispatch the RFQ."}
                      </p>
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* TAB 5: TCO & LANDED COST SIMULATION */}
              <TabsContent value="tco" className="flex-1 min-h-0 overflow-y-auto p-6 m-0 space-y-6">
                {/* ============================================================ */}
                {/* SECTION 0: PRE-DISPATCH CONTRACTS & SOW SUMMARY BY FABRICATOR */}
                {/* ============================================================ */}
                <div className="rounded-2xl border border-border bg-card/90 p-5 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <ClipboardCheck className="h-4 w-4 text-emerald-400" />
                        <span>Contract Allocation Summary by Manufacturer (Pre-Dispatch Matrix)</span>
                        <Badge
                          variant="secondary"
                          className="text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                        >
                          {newRfqManufacturers.length} RFQ(s) to Generate
                        </Badge>
                      </h4>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Verification of contracts and approvals for each fabricator prior to issuing quote requests.
                      </p>
                    </div>
                    {newRfqManufacturers.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setRfqModalTab("contracts")}
                        className="h-7 text-xs border-primary/30 text-primary hover:bg-primary/10 gap-1.5"
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        Adjust Contracts in Step 3
                      </Button>
                    )}
                  </div>

                  {newRfqManufacturers.length === 0 ? (
                    <div className="p-6 text-center text-xs text-muted-foreground italic border border-dashed rounded-xl bg-muted/10">
                      No manufacturers selected. Return to Step 2 (Manufacturer Dispatch) to select fabricators for this RFQ.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-border bg-background/50">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-muted/70 text-muted-foreground border-b border-border text-[11px]">
                            <th className="py-2.5 px-3.5 font-semibold">Tower Manufacturer</th>
                            <th className="py-2.5 px-3 font-semibold">Steel (Plates SOW)</th>
                            <th className="py-2.5 px-3 font-semibold">Flanges (SOW)</th>
                            <th className="py-2.5 px-3 font-semibold">Door Frames</th>
                            <th className="py-2.5 px-3 font-semibold">Internals</th>
                            <th className="py-2.5 px-3 font-semibold text-center">SOW Status</th>
                            <th className="py-2.5 px-3 text-right font-semibold">Configuration</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {newRfqManufacturers.map((mName) => {
                            const mConfig = contractsByManufacturer[mName] || resolveContractsForManufacturer(mName);
                            return (
                              <tr key={mName} className="hover:bg-muted/30 transition-colors">
                                <td className="py-3 px-3.5 font-bold text-foreground">
                                  <div className="flex items-center gap-2">
                                    <Factory className={`h-4 w-4 shrink-0 ${mName.includes(" [Var.") ? "text-purple-500" : "text-primary"}`} />
                                    <span>{mName.includes(" [Var.") ? mName.split(" [Var.")[0] : mName}</span>
                                    {mName.includes(" [Var.") ? (
                                      <Badge variant="outline" className="text-[9.5px] bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30 font-semibold font-mono">
                                        {mConfig.variantLabel || mName.match(/\[([^\]]+)\]/)?.[1] || "Variant"}
                                      </Badge>
                                    ) : newRfqManufacturers.some((k) => k.startsWith(`${mName} [Var.`)) ? (
                                      <Badge variant="outline" className="text-[9.5px] bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30 font-semibold font-mono">
                                        Base (Var. A)
                                      </Badge>
                                    ) : null}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-foreground text-[11px]">{mConfig.steelProvider || "—"}</div>
                                  <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[140px]" title={resolveContractDisplayName("steel", mConfig.steelContract, "No contract")}>
                                    {resolveContractDisplayName("steel", mConfig.steelContract, "No contract")}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-foreground text-[11px]">{mConfig.flangesProvider || "—"}</div>
                                  <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[140px]" title={resolveContractDisplayName("flanges", mConfig.flangesContract, "No contract")}>
                                    {resolveContractDisplayName("flanges", mConfig.flangesContract, "No contract")}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-foreground text-[11px]">{mConfig.doorFramesProvider || "—"}</div>
                                  <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[140px]" title={resolveContractDisplayName("doorframes", mConfig.doorFramesContract, "No contract")}>
                                    {resolveContractDisplayName("doorframes", mConfig.doorFramesContract, "No contract")}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-foreground text-[11px]">{mConfig.internalsProvider || "—"}</div>
                                  <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[140px]" title={resolveContractDisplayName("internals", mConfig.internalsContract, "Default BOM")}>
                                    {resolveContractDisplayName("internals", mConfig.internalsContract, "Default BOM")}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-center">
                                  {mConfig.isSowCompliant ? (
                                    <Badge variant="outline" className="text-[10px] bg-emerald-500/15 text-emerald-400 border-emerald-500/30 font-medium">
                                      ✓ SOW Validated
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="text-[10px] bg-amber-500/15 text-amber-400 border-amber-500/30 font-medium">
                                      Customized
                                    </Badge>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => {
                                      setActiveContractTm(mName);
                                      applyContractsForManufacturer(mName, mConfig);
                                      setRfqModalTab("contracts");
                                    }}
                                    className="h-6 px-2 text-[10px] text-primary hover:bg-primary/15 font-semibold"
                                  >
                                    Edit →
                                  </Button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* ============================================================ */}
                {/* SECTION 1: TURBINE CONFIGURATION ORDER (TCO) & SPECS LINKING */}
                {/* ============================================================ */}
                <div className="rounded-2xl border border-border bg-card/80 p-5 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-foreground flex items-center gap-2">
                        <span>Turbine Configuration Order (TCO)</span>
                        {projectTco && (
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-mono font-bold ${
                              projectTco.status.includes("Verified")
                                ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                                : projectTco.status.includes("Matched")
                                ? "bg-blue-500/15 text-blue-400 border-blue-500/30"
                                : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                            }`}
                          >
                            {projectTco.status}
                          </Badge>
                        )}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        Direct contract technical specification synced with OneDrive: <code className="text-foreground">/Turbine Configuration Order - Turbine Configuration Order (TCO)/</code>
                      </p>
                    </div>

                    {/* Stats pill */}
                    <div className="flex items-center gap-2 text-xs">
                      {tcoStats && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-muted/60 border border-border/80 text-[11px] font-mono text-muted-foreground">
                          <span>Sync: <strong className="text-foreground">{tcoStats.verifiedCount + tcoStats.variantCount + tcoStats.fuzzyCount}/{tcoStats.totalProjects} ({tcoStats.matchRatePercentage}%)</strong></span>
                        </div>
                      )}
                      {projectTco?.specs?.tcoRevision && (
                        <Badge variant="secondary" className="font-mono text-xs px-2.5 py-1">
                          Rev: {projectTco.specs.tcoRevision}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {newRfqProjectName ? (
                    <div className="space-y-4">
                      {(() => {
                        const allOptions = projectTco?.activeOptions || [];
                        const tmImpactOptions = allOptions.filter((o) => o.impactsTowerManufacturer);
                        const tmImpactCount = tmImpactOptions.length;
                        const coldClimateCount = allOptions.filter(
                          (o) => o.category === "Blades" || o.name.toLowerCase().includes("ice")
                        ).length;
                        const restrictions = projectTco?.restrictions || [];
                        const scopeSplits = projectTco?.scopeSplits || {};

                        const catCounts: Record<string, number> = {
                          ALL: allOptions.length,
                          TM: tmImpactCount,
                          Blades: allOptions.filter((o) => o.category === "Blades").length,
                          Tower: allOptions.filter((o) => o.category === "Tower").length,
                          Nacelle: allOptions.filter((o) => o.category === "Nacelle").length,
                          Electrical: allOptions.filter((o) => o.category === "Electrical").length,
                          Safety: allOptions.filter((o) => o.category === "Safety").length,
                        };

                        const filteredOptions = allOptions.filter((o) => {
                          if (newRfqTcoCategoryFilter === "TM" && !o.impactsTowerManufacturer) return false;
                          if (
                            newRfqTcoCategoryFilter !== "ALL" &&
                            newRfqTcoCategoryFilter !== "TM" &&
                            o.category !== newRfqTcoCategoryFilter
                          )
                            return false;

                          if (newRfqTcoSearchFilter.trim()) {
                            const q = newRfqTcoSearchFilter.toLowerCase();
                            const matchesName = o.name.toLowerCase().includes(q);
                            const matchesRef = (o.refDocument || "").toLowerCase().includes(q);
                            const matchesComment = (o.comments || "").toLowerCase().includes(q);
                            const matchesCat = o.category.toLowerCase().includes(q);
                            return matchesName || matchesRef || matchesComment || matchesCat;
                          }
                          return true;
                        });

                        return (
                          <div className="space-y-4">
                            {/* Executive Header Banner */}
                            <div className="p-4 rounded-xl bg-muted/30 border border-border space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-foreground truncate font-mono">
                                      {selectedTcoRevision || projectTco?.tcoFile || "TCO Contract Document Pending"}
                                    </span>
                                    {projectTco?.tcoFile && (
                                      <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 py-0">
                                        Verified
                                      </Badge>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-muted-foreground block truncate">
                                    Project Key: <strong className="text-foreground font-mono">{projectTco?.projectKey || (selectedProject as any)?.key || "N/A"}</strong> · Wind Farm: <strong className="text-foreground">{newRfqProjectName}</strong> ({newRfqQty} WTG)
                                  </span>
                                </div>

                                {/* Revisions dropdown if multiple */}
                                {projectTco && projectTco.revisions && projectTco.revisions.length > 1 && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-[11px] text-muted-foreground font-medium">Revisions:</span>
                                    <select
                                      value={selectedTcoRevision}
                                      onChange={(e) => setSelectedTcoRevision(e.target.value)}
                                      className="h-7 text-xs bg-background rounded-md border border-border text-foreground px-2 font-mono"
                                    >
                                      {projectTco.revisions.map((rev) => (
                                        <option key={rev} value={rev}>
                                          {rev}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </div>

                              {/* Executive Summary Badges */}
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/50 text-[11px]">
                                <span className="px-2.5 py-1 rounded-md bg-background border border-border text-foreground font-medium">
                                  <strong className="font-semibold text-foreground">{allOptions.length}</strong> Confirmed Active Options (YES)
                                </span>
                                <span className="px-2.5 py-1 rounded-md bg-background border border-border text-foreground font-medium">
                                  <strong className="font-semibold text-foreground">{tmImpactCount}</strong> Tower Directives
                                </span>
                                {scopeSplits.anchorCage && (
                                  <span className="px-2.5 py-1 rounded-md bg-background border border-border text-foreground font-medium">
                                    Foundation Scope: <strong className="font-semibold text-primary">{scopeSplits.anchorCage}</strong>
                                  </span>
                                )}
                                {coldClimateCount > 0 && (
                                  <span className="px-2.5 py-1 rounded-md bg-background border border-border text-foreground font-medium">
                                    <strong className="font-semibold text-foreground">{coldClimateCount}</strong> Cold Climate / AIS
                                  </span>
                                )}
                                {restrictions.length > 0 && (
                                  <span className="px-2.5 py-1 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 font-medium">
                                    <strong className="font-semibold">{restrictions.length}</strong> Transport & Sourcing Restrictions
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* ============================================================ */}
                            {/* SEGMENTED VIEW SELECTOR (OPTION A: 3 EXECUTIVE VIEWS)        */}
                            {/* ============================================================ */}
                            <div className="flex items-center gap-1 p-1 bg-muted/40 rounded-xl border border-border text-xs">
                              <button
                                type="button"
                                onClick={() => setNewRfqTcoSubView("TM")}
                                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
                                  newRfqTcoSubView === "TM"
                                    ? "bg-background text-foreground shadow-xs border border-border"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                1. Tower Scope & Directives ({tmImpactCount} Directives)
                              </button>
                              <button
                                type="button"
                                onClick={() => setNewRfqTcoSubView("ALL_YES")}
                                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
                                  newRfqTcoSubView === "ALL_YES"
                                    ? "bg-background text-foreground shadow-xs border border-border"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                2. All Contractual Options Matrix ({allOptions.length} Active YES)
                              </button>
                              <button
                                type="button"
                                onClick={() => setNewRfqTcoSubView("FULL_DOC")}
                                className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition-all ${
                                  newRfqTcoSubView === "FULL_DOC"
                                    ? "bg-background text-foreground shadow-xs border border-border"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                3. Full Document Audit (Word Document)
                              </button>
                            </div>

                            {/* ============================================================ */}
                            {/* SUB-VIEW 1: TOWER SCOPE & DIRECTIVES (FOR FABRICATOR / RFQ)  */}
                            {/* ============================================================ */}
                            {newRfqTcoSubView === "TM" && (
                              <div className="space-y-4">
                                {/* A) Physical Tower Specification Sheet */}
                                <div className="rounded-xl border border-border bg-background overflow-hidden shadow-2xs">
                                  <div className="px-4 py-2.5 bg-muted/40 border-b border-border flex items-center justify-between">
                                    <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                      Physical Tower Technical Specification Sheet (Manufacturer Scope)
                                    </h5>
                                    <span className="text-[11px] text-muted-foreground">
                                      Governing baseline for tower rolling, dimensions and coating
                                    </span>
                                  </div>

                                  <div className="divide-y divide-border/60 text-xs">
                                    {/* Row 1: Model & Tower Variant */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/60">
                                      <div className="p-3.5 flex items-center justify-between">
                                        <div>
                                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">Turbine Model</span>
                                          <span className="font-semibold text-foreground text-sm">{projectTco?.specs?.turbineModel || newRfqModel || "Delta4000 Standard"}</span>
                                        </div>
                                        <Badge variant="outline" className="text-[10px]">Certified Platform</Badge>
                                      </div>
                                      <div className="p-3.5 flex items-center justify-between">
                                        <div>
                                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">Hub Height & Tower Variant</span>
                                          <span className="font-mono font-bold text-primary text-sm">{projectTco?.specs?.towerVariant || "Standard Hub Height"}</span>
                                        </div>
                                        <span className="text-[11px] text-muted-foreground">Tubular steel sections</span>
                                      </div>
                                    </div>

                                    {/* Row 2: Paint Coating & Access Door */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/60">
                                      {(() => {
                                        const normPaint =
                                          projectTco?.paintingSystemNormalized ??
                                          normalizeTcoPaintingSystem({
                                            tcoFile: projectTco?.tcoFile ?? null,
                                            towerBasicsCorrosion: projectTco?.towerBasics?.corrosionProtection,
                                            towerBasicsComments: projectTco?.towerBasics?.comments,
                                            specsPaintingSystem: projectTco?.specs?.paintingSystem,
                                            allowSpecsFallback: Boolean(projectTco?.tcoFile),
                                          });
                                        const showPaintNote =
                                          Boolean(normPaint.comment) &&
                                          (normPaint.code === "OTHER" ||
                                            normPaint.code === "C3_C4_VH_SPECIAL" ||
                                            normPaint.code === "C4_C5_VH_SPECIAL");
                                        return (
                                          <div className="p-3.5 flex items-center justify-between gap-2">
                                            <div>
                                              <span className="text-[10px] uppercase font-bold text-muted-foreground block">Surface Coating (ISO 12944)</span>
                                              <span className="font-semibold text-foreground">{normPaint.label}</span>
                                              {showPaintNote && (
                                                <span className="block text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                                                  {normPaint.comment}
                                                </span>
                                              )}
                                            </div>
                                            {normPaint.rfqCode && (
                                              <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                  if (normPaint.rfqCode) {
                                                    setNewRfqPaintingSystem(normPaint.rfqCode);
                                                  }
                                                }}
                                                className="h-6 px-2 text-[10px] text-primary hover:bg-primary/10 font-medium shrink-0"
                                              >
                                                Sync to RFQ
                                              </Button>
                                            )}
                                          </div>
                                        );
                                      })()}
                                      <div className="p-3.5 flex items-center justify-between">
                                        <div>
                                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">Tower Door & RC2 Security Lock</span>
                                          <span className="font-semibold text-foreground">{projectTco?.specs?.doorLock || "RC2 Security Cylinder"}</span>
                                        </div>
                                        <span className="text-[11px] text-muted-foreground">DIN EN 1627</span>
                                      </div>
                                    </div>

                                    {/* Row 3: Service Lift & Aviation Lights */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/60">
                                      <div className="p-3.5 flex items-center justify-between">
                                        <div>
                                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">Service Lift System</span>
                                          <span className="font-semibold text-foreground">{projectTco?.specs?.elevator || "Included (Hailo TP2)"}</span>
                                        </div>
                                        <span className="text-[11px] text-muted-foreground">Ladder-guided (ISO 21467)</span>
                                      </div>
                                      <div className="p-3.5 flex items-center justify-between">
                                        <div>
                                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">Aviation Obstruction Lights</span>
                                          <span className="font-semibold text-foreground">{projectTco?.specs?.aviationLights || "Dual Medium-Intensity Beacons"}</span>
                                        </div>
                                        <span className="text-[11px] text-muted-foreground">ICAO / Civil Aviation</span>
                                      </div>
                                    </div>

                                    {/* Row 4: Foundation Scope Split & Delivery */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/60">
                                      <div className="p-3.5 flex items-center justify-between bg-muted/15">
                                        <div>
                                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">Foundation Scope Split / Anchor Bolt Cage</span>
                                          <span className="font-mono font-bold text-primary">{scopeSplits.anchorCage || projectTco?.specs?.anchorCage || "Pre-assembled Bolt Cage"}</span>
                                        </div>
                                        <Badge variant="outline" className="text-[10px] bg-background">TCO Contract Clause</Badge>
                                      </div>
                                      <div className="p-3.5 flex items-center justify-between">
                                        <div>
                                          <span className="text-[10px] uppercase font-bold text-muted-foreground block">Delivery Destination & Logistics</span>
                                          <span className="font-semibold text-foreground">{projectTco?.specs?.siteDelivery || `${selectedProject?.installationCountry || 'Europe'} - Direct Site`}</span>
                                        </div>
                                        <span className="text-[11px] text-muted-foreground">Incoterm DAP</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* B) Sourcing, Transport & Weight Restrictions (Table 13) */}
                                {restrictions.length > 0 && (
                                  <div className="p-3.5 bg-muted/40 border border-border rounded-xl text-xs space-y-2">
                                    <div className="font-bold text-foreground uppercase tracking-wide text-[11px]">
                                      Contractual Sourcing, Transport & Weight Restrictions (TCO Table 13)
                                    </div>
                                    <div className="space-y-2">
                                      {restrictions.map((r, rIdx) => (
                                        <div key={rIdx} className="bg-background p-2.5 rounded-lg border border-border text-foreground">
                                          <div className="font-semibold">
                                            {r.component}: <span className="font-normal text-muted-foreground">{r.rule}</span>
                                          </div>
                                          {r.reason && (
                                            <p className="text-[11px] text-muted-foreground mt-1 font-mono leading-relaxed">
                                              {r.reason}
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* C) Specific Manufacturing Directives Table */}
                                <div className="rounded-xl border border-border bg-background overflow-hidden shadow-2xs">
                                  <div className="px-4 py-2.5 bg-muted/40 border-b border-border flex items-center justify-between">
                                    <h5 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                      Specific Manufacturing Directives for Tower Fabricator ({tmImpactOptions.length})
                                    </h5>
                                    <span className="text-[11px] text-muted-foreground">
                                      Welding, drilling, bracket or assembly requirements to be included in TM quote
                                    </span>
                                  </div>

                                  {tmImpactOptions.length > 0 ? (
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left text-xs border-collapse">
                                        <thead className="bg-muted/30 text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
                                          <tr>
                                            <th className="py-2.5 px-4 font-semibold w-24">Scope</th>
                                            <th className="py-2.5 px-4 font-semibold">Directive / Option Name</th>
                                            <th className="py-2.5 px-4 font-semibold w-44">Sales Ref</th>
                                            <th className="py-2.5 px-4 font-semibold">Manufacturing / Drawing Requirement</th>
                                            <th className="py-2.5 px-4 font-semibold text-right w-20">Status</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/60">
                                          {tmImpactOptions.map((opt) => (
                                            <tr key={opt.id} className="hover:bg-muted/20 transition-colors">
                                              <td className="py-3 px-4">
                                                <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                                                  {opt.category}
                                                </Badge>
                                              </td>
                                              <td className="py-3 px-4 font-semibold text-foreground">
                                                {opt.name}
                                              </td>
                                              <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground">
                                                {opt.refDocument || "—"}
                                              </td>
                                              <td className="py-3 px-4 text-[11px] text-foreground leading-relaxed">
                                                {opt.comments ? (
                                                  <div className="p-2 rounded bg-muted/40 border border-border/60 font-mono text-[11px]">
                                                    {opt.comments}
                                                  </div>
                                                ) : (
                                                  <span className="text-muted-foreground italic">Standard execution</span>
                                                )}
                                              </td>
                                              <td className="py-3 px-4 text-right">
                                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[10px] font-bold">
                                                  YES
                                                </Badge>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="p-6 text-center text-xs text-muted-foreground italic">
                                      No additional direct tower manufacturing directives detected for this project.
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* ============================================================ */}
                            {/* SUB-VIEW 2: ALL CONTRACTUAL OPTIONS MATRIX (FULL TURBINE)    */}
                            {/* ============================================================ */}
                            {newRfqTcoSubView === "ALL_YES" && (
                              <div className="space-y-3">
                                {/* Search & Category Filter Header */}
                                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-muted/30 p-2.5 rounded-xl border border-border">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {[
                                      { id: "ALL", label: `All (${catCounts.ALL})` },
                                      { id: "Blades", label: `Blades & Anti-Icing (${catCounts.Blades})` },
                                      { id: "Nacelle", label: `Nacelle (${catCounts.Nacelle})` },
                                      { id: "Electrical", label: `Electrical (${catCounts.Electrical})` },
                                      { id: "Safety", label: `Safety & Access (${catCounts.Safety})` },
                                      { id: "Tower", label: `Tower (${catCounts.Tower})` },
                                    ]
                                      .filter((btn) => btn.id === "ALL" || (catCounts[btn.id] || 0) > 0)
                                      .map((btn) => (
                                        <button
                                          key={btn.id}
                                          type="button"
                                          onClick={() => setNewRfqTcoCategoryFilter(btn.id)}
                                          className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                                            newRfqTcoCategoryFilter === btn.id
                                              ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                              : "bg-background text-muted-foreground hover:text-foreground hover:bg-muted border border-border"
                                          }`}
                                        >
                                          {btn.label}
                                        </button>
                                      ))}
                                  </div>

                                  <div className="relative min-w-[240px]">
                                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                      value={newRfqTcoSearchFilter}
                                      onChange={(e) => setNewRfqTcoSearchFilter(e.target.value)}
                                      placeholder="Search by name, ref, or note (e.g. CSA, AIS)..."
                                      className="h-8 pl-8 text-xs bg-background"
                                    />
                                  </div>
                                </div>

                                {/* Full Options Data Table */}
                                <div className="rounded-xl border border-border bg-background overflow-hidden shadow-2xs">
                                  {filteredOptions.length > 0 ? (
                                    <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                                      <table className="w-full text-left text-xs border-collapse">
                                        <thead className="bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border sticky top-0 z-10">
                                          <tr>
                                            <th className="py-2.5 px-4 font-semibold w-24">Scope</th>
                                            <th className="py-2.5 px-4 font-semibold">Confirmed Option Name</th>
                                            <th className="py-2.5 px-4 font-semibold w-40">Sales Document Ref</th>
                                            <th className="py-2.5 px-4 font-semibold">Technical Note / Specification</th>
                                            <th className="py-2.5 px-4 font-semibold text-center w-28">Impact</th>
                                            <th className="py-2.5 px-4 font-semibold text-right w-16">Status</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/60">
                                          {filteredOptions.map((opt) => (
                                            <tr key={opt.id} className="hover:bg-muted/20 transition-colors">
                                              <td className="py-2.5 px-4">
                                                <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                                                  {opt.category}
                                                </Badge>
                                              </td>
                                              <td className="py-2.5 px-4 font-semibold text-foreground">
                                                {opt.name}
                                              </td>
                                              <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground">
                                                {opt.refDocument || "—"}
                                              </td>
                                              <td className="py-2.5 px-4 text-[11px] text-foreground">
                                                {opt.comments ? (
                                                  <span className="font-mono text-muted-foreground">{opt.comments}</span>
                                                ) : (
                                                  <span className="text-muted-foreground/60 italic">—</span>
                                                )}
                                              </td>
                                              <td className="py-2.5 px-4 text-center">
                                                {opt.impactsTowerManufacturer ? (
                                                  <Badge className="bg-primary/10 text-primary border-primary/25 text-[10px] py-0 px-2 font-semibold">
                                                    Tower Directive
                                                  </Badge>
                                                ) : (
                                                  <span className="text-[10px] text-muted-foreground">Turbine / Nacelle</span>
                                                )}
                                              </td>
                                              <td className="py-2.5 px-4 text-right">
                                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[10px] font-bold py-0">
                                                  YES
                                                </Badge>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  ) : (
                                    <div className="py-12 text-center text-muted-foreground text-xs italic bg-muted/10">
                                      No options found matching your search filter.
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* ============================================================ */}
                            {/* SUB-VIEW 3: FULL DOCUMENT AUDIT (ORIGINAL WORD COPY)         */}
                            {/* ============================================================ */}
                            {newRfqTcoSubView === "FULL_DOC" && (
                              <div className="space-y-3">
                                <div className="p-3 bg-muted/30 border border-border rounded-xl text-xs flex items-center justify-between">
                                  <div>
                                    <span className="font-semibold text-foreground block">
                                      Full Contract Document Audit (Copy of Original Word File)
                                    </span>
                                    <span className="text-[11px] text-muted-foreground">
                                      Inspecting complete order: all unselected (NO) options, Medium Voltage tables, and administrative contractual clauses
                                    </span>
                                  </div>
                                  <Badge variant="outline" className="text-[10px] font-mono">
                                    {selectedTcoRevision || projectTco?.tcoFile}
                                  </Badge>
                                </div>
                                <div className="p-4 border border-border rounded-xl bg-background">
                                  <TcoFullDocumentView
                                    projectName={newRfqProjectName}
                                    sourceFile={selectedTcoRevision || projectTco?.tcoFile}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-muted-foreground italic border border-dashed rounded-xl bg-muted/10">
                      Please select a project in Tab 1 (Scope & Demand) to load and inspect the Turbine Configuration Order (TCO) and contractual specifications.
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>

            {/* PINNED BOTTOM FOOTER BAR */}
            <div className="px-6 py-3 border-t border-border bg-muted/40 flex items-center justify-end shrink-0">
              <div className="flex items-center gap-2">
                {rfqModalTab !== "scope" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (rfqModalTab === "tco") setRfqModalTab("schedule");
                      else if (rfqModalTab === "schedule") setRfqModalTab("contracts");
                      else if (rfqModalTab === "contracts") setRfqModalTab("manufacturers");
                      else if (rfqModalTab === "manufacturers") setRfqModalTab("scope");
                    }}
                    className="h-8 text-xs border-border text-foreground hover:bg-muted"
                  >
                    Back
                  </Button>
                )}

                {(!isLogisticsOnlyMode(rfqDispatchMode) ? rfqModalTab !== "tco" : rfqModalTab !== "manufacturers") && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      if (rfqModalTab === "scope") setRfqModalTab("manufacturers");
                      else if (!isLogisticsOnlyMode(rfqDispatchMode) && rfqModalTab === "manufacturers") setRfqModalTab("contracts");
                      else if (!isLogisticsOnlyMode(rfqDispatchMode) && rfqModalTab === "contracts") setRfqModalTab("schedule");
                      else if (!isLogisticsOnlyMode(rfqDispatchMode) && rfqModalTab === "schedule") setRfqModalTab("tco");
                    }}
                    className="h-8 text-xs bg-muted hover:bg-muted/80 text-foreground border border-border"
                  >
                    Next Step →
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAttemptCloseSheet}
                  className="h-8 text-xs border-border hover:bg-muted text-foreground"
                >
                  Cancel
                </Button>

                {!isLogisticsOnlyMode(rfqDispatchMode) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSaveDraft}
                  disabled={isSubmitting || !newRfqProjectName}
                  className="h-8 text-xs border-purple-500/40 text-purple-600 dark:text-purple-400 bg-purple-500/10 hover:bg-purple-500/20 font-medium"
                >
                  <Bookmark className="h-3.5 w-3.5 mr-1 text-purple-500" />
                  {activeDraftId ? "Update Draft" : "Save Draft"}
                </Button>
                )}

                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    isSubmitting ||
                    isDispatchingLogistics ||
                    !newRfqProjectName ||
                    newRfqManufacturers.length === 0 ||
                    (!isLogisticsOnlyMode(rfqDispatchMode) && currentModelMaxQty === 0) ||
                    newRfqQty <= 0
                  }
                  className={`h-8 text-xs font-medium shadow-sm ${
                    isLogisticsOnlyMode(rfqDispatchMode)
                      ? "bg-[#0D3A6B] hover:bg-[#0D3A6B]/90 text-white"
                      : "bg-primary hover:bg-primary/90 text-primary-foreground"
                  }`}
                >
                  {isSubmitting || isDispatchingLogistics ? (
                    <span className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 animate-spin" />
                      Dispatching...
                    </span>
                  ) : isLogisticsOnlyMode(rfqDispatchMode) ? (
                    <span className="flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5" />
                      Review &amp; Request TOWER LOG ({normalizeBaseManufacturerNames(newRfqManufacturers).length})
                    </span>
                  ) : rfqDispatchMode === "tm_only" ? (
                    <span className="flex items-center gap-1.5">
                      <Send className="h-3.5 w-3.5" />
                      Review &amp; Dispatch TM RFQs ({newRfqManufacturers.length})
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <Send className="h-3.5 w-3.5" />
                      Review &amp; Dispatch RFQs ({newRfqManufacturers.length})
                    </span>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* DIALOG: UNSAVED CHANGES CONFIRMATION ON RFQ WORKBENCH (OPTION 2) */}
      <AlertDialog open={isUnsavedChangesDialogOpen} onOpenChange={setIsUnsavedChangesDialogOpen}>
        <AlertDialogContent className="max-w-md bg-card border-border shadow-2xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-3 mb-1">
              <div className="h-10 w-10 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <AlertDialogTitle className="text-base font-bold text-foreground">
                  Unsaved Changes in RFQ Workbench
                </AlertDialogTitle>
                <p className="text-xs text-muted-foreground">
                  RFQ configuration in progress
                </p>
              </div>
            </div>
            <AlertDialogDescription className="text-xs leading-relaxed text-muted-foreground pt-2">
              You have unsaved changes for project{" "}
              <span className="font-semibold text-foreground underline decoration-primary/40 underline-offset-2">
                {newRfqProjectName || "in progress"}
              </span>
              . Would you like to save this configuration as a draft to resume later, or discard your changes?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2 mt-2 pt-2 border-t border-border/50">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsUnsavedChangesDialogOpen(false)}
              className="text-xs h-8 text-muted-foreground hover:text-foreground"
            >
              Continue Editing
            </Button>
            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDiscardAndClose}
                className="text-xs h-8 border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 hover:border-rose-500/50"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Discard & Close
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveDraftAndClose}
                disabled={isSubmitting}
                className="text-xs h-8 bg-purple-600 hover:bg-purple-700 text-white shadow-sm flex items-center gap-1.5 font-medium"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save Draft
              </Button>
            </div>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DIALOG: CONFIRMATION & PRE-DISPATCH CONTRACT SUMMARY */}
      <Dialog open={isConfirmDispatchOpen} onOpenChange={setIsConfirmDispatchOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden bg-background border-border text-foreground shadow-2xl">
          <DialogHeader className="p-6 pb-4 border-b border-border bg-muted/20 shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/10 text-primary border border-primary/20">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
                  Confirm Official RFQ Dispatch
                  <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30">
                    {newRfqManufacturers.length} {newRfqManufacturers.length === 1 ? "Manufacturer" : "Manufacturers"}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`text-xs ${
                      rfqDispatchMode === "tm_only"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                    }`}
                  >
                    {rfqDispatchMode === "tm_only" ? "TM Only (No Logistics Email)" : "TM + Logistics"}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Verify the parameter summary and assigned contract matrix per fabricator before dispatching.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Project Specs Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl border border-border bg-muted/20">
                <div className="text-[10px] uppercase font-bold text-muted-foreground">Project</div>
                <div className="font-bold text-foreground text-sm truncate" title={newRfqProjectName}>
                  {newRfqProjectName || "—"}
                </div>
                <div className="text-[10px] text-muted-foreground truncate">
                  {selectedProject?.installationCountry || selectedProject?.country || "Europe"}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-border bg-muted/20">
                <div className="text-[10px] uppercase font-bold text-muted-foreground">Tower Model</div>
                <div className="font-bold text-foreground text-sm truncate" title={newRfqModel}>
                  {newRfqModel || "—"}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {(selectedProject as any)?.hubHeight ? `${(selectedProject as any).hubHeight}m HH` : "Standard Spec"}
                </div>
              </div>

              <div className="p-3 rounded-xl border border-border bg-muted/20">
                <div className="text-[10px] uppercase font-bold text-muted-foreground">Requested Quantity</div>
                <div className="font-bold text-foreground text-sm">
                  {newRfqQty} <span className="text-xs font-normal text-muted-foreground">WTG</span>
                </div>
                <div className="text-[10px] text-emerald-500 font-medium">
                  {currentModelMaxQty} WTG remaining in project
                </div>
              </div>

              <div className="p-3 rounded-xl border border-border bg-muted/20">
                <div className="text-[10px] uppercase font-bold text-muted-foreground">Logistics Scope</div>
                <div className="font-bold text-foreground text-sm truncate">
                  Direct Buy DDP
                </div>
                <div className="text-[10px] text-muted-foreground">
                  Defined by purchase contracts
                </div>
              </div>
            </div>

            {/* Matrix of Contracts per TM */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  Direct Buy Contract Matrix per Manufacturer
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Each manufacturer will receive an individual RFQ with these linked contracts
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border bg-background shadow-xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/60 text-muted-foreground border-b border-border text-[11px]">
                      <th className="py-2.5 px-3.5 font-semibold">Fabricator (Manufacturer)</th>
                      <th className="py-2.5 px-3 font-semibold">Steel (Plates)</th>
                      <th className="py-2.5 px-3 font-semibold">Flanges</th>
                      <th className="py-2.5 px-3 font-semibold">Door Frames</th>
                      <th className="py-2.5 px-3 font-semibold">Internals</th>
                      <th className="py-2.5 px-3 font-semibold text-center">SOW Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {newRfqManufacturers.map((mName) => {
                      const mConfig = contractsByManufacturer[mName] || resolveContractsForManufacturer(mName);
                      return (
                        <tr key={mName} className="hover:bg-muted/20 transition-colors">
                          <td className="py-3 px-3.5 font-bold text-foreground">
                            <div className="flex items-center gap-2">
                              <Factory className={`h-3.5 w-3.5 shrink-0 ${mName.includes(" [Var.") ? "text-purple-500" : "text-primary"}`} />
                              <span>{mName.includes(" [Var.") ? mName.split(" [Var.")[0] : mName}</span>
                              {mName.includes(" [Var.") ? (
                                <Badge variant="outline" className="text-[9px] bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30 font-semibold font-mono">
                                  {mConfig.variantLabel || mName.match(/\[([^\]]+)\]/)?.[1] || "Variant"}
                                </Badge>
                              ) : newRfqManufacturers.some((k) => k.startsWith(`${mName} [Var.`)) ? (
                                <Badge variant="outline" className="text-[9px] bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30 font-semibold font-mono">
                                  Base (Var. A)
                                </Badge>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-foreground text-[11px]">{mConfig.steelProvider || "—"}</div>
                            <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[130px]" title={resolveContractDisplayName("steel", mConfig.steelContract, "No contract")}>
                              {resolveContractDisplayName("steel", mConfig.steelContract, "No contract")}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-foreground text-[11px]">{mConfig.flangesProvider || "—"}</div>
                            <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[130px]" title={resolveContractDisplayName("flanges", mConfig.flangesContract, "No contract")}>
                              {resolveContractDisplayName("flanges", mConfig.flangesContract, "No contract")}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-foreground text-[11px]">{mConfig.doorFramesProvider || "—"}</div>
                            <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[130px]" title={resolveContractDisplayName("doorframes", mConfig.doorFramesContract, "No contract")}>
                              {resolveContractDisplayName("doorframes", mConfig.doorFramesContract, "No contract")}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-foreground text-[11px]">{mConfig.internalsProvider || "—"}</div>
                            <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[130px]" title={resolveContractDisplayName("internals", mConfig.internalsContract, "Default BOM")}>
                              {resolveContractDisplayName("internals", mConfig.internalsContract, "Default BOM")}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center">
                            {mConfig.isSowCompliant ? (
                              <Badge variant="outline" className="text-[10px] bg-emerald-500/15 text-emerald-400 border-emerald-500/30 font-medium">
                                ✓ SOW Validated
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] bg-amber-500/15 text-amber-400 border-amber-500/30 font-medium">
                                Customized
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Capacity Planning & Delivery Schedule Summary per Manufacturer */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                  Capacity Planning & Delivery Schedule Summary
                </h4>
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className={`text-[10px] font-semibold ${
                      capaAllocationMode === "split" && newRfqManufacturers.length > 1
                        ? "bg-indigo-500/15 text-indigo-400 border-indigo-500/30"
                        : "bg-primary/10 text-primary border-primary/30"
                    }`}
                  >
                    {capaAllocationMode === "split" && newRfqManufacturers.length > 1
                      ? `Split Project Allocation (${totalCapaProjectWtg} WTG total)`
                      : "Full Scope Competitive Tender (100% per Fabricator)"}
                  </Badge>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border bg-background shadow-xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/60 text-muted-foreground border-b border-border text-[11px]">
                      <th className="py-2.5 px-3.5 font-semibold">Fabricator (Manufacturer)</th>
                      <th className="py-2.5 px-3 font-semibold">Allocated Volume</th>
                      <th className="py-2.5 px-3 font-semibold">1st EXW Date</th>
                      <th className="py-2.5 px-3 font-semibold">Production Window</th>
                      <th className="py-2.5 px-3 font-semibold">Weekly Section Schedule (Capa Planning)</th>
                      <th className="py-2.5 px-3 font-semibold text-center">Schedule Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {newRfqManufacturers.map((mName, idx) => {
                      const mSchedule = getEffectiveScheduleForManufacturer(mName, idx);
                      const isCustomSchedule = Boolean(deliverySchedulesByManufacturer[mName]);
                      const allocWtg = Math.round((mSchedule?.totalWtg ?? getAllocatedWtgForManufacturer(mName, idx)) * 10) / 10;
                      const allocSec = Math.round(mSchedule?.totalSections ?? allocWtg * defaultSectionsPerTower);
                      const sharePct =
                        totalCapaProjectWtg > 0 ? Math.round((allocWtg / totalCapaProjectWtg) * 100) : 100;
                      const activeWeeks = (mSchedule?.weeklySchedule || [])
                        .filter((w) => (w.sections || 0) > 0)
                        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                      const firstCw = activeWeeks[0]?.cw;
                      const lastCw = activeWeeks[activeWeeks.length - 1]?.cw;
                      const firstExw = mSchedule?.firstExwDate || activeWeeks[0]?.date || "—";

                      return (
                        <tr key={`capa-${mName}`} className="hover:bg-muted/20 transition-colors">
                          <td className="py-3 px-3.5 font-bold text-foreground">
                            <div className="flex items-center gap-2">
                              <Factory className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                              <span>{mName.includes(" [Var.") ? mName.split(" [Var.")[0] : mName}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-foreground text-[11px] font-mono">
                              {allocWtg} WTG · {allocSec} sec
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {capaAllocationMode === "split" && newRfqManufacturers.length > 1
                                ? `${sharePct}% of project scope`
                                : "100% project scope"}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono font-bold text-indigo-400 text-[11px]">
                              {firstExw}
                            </div>
                            <div className="text-[10px] text-muted-foreground font-mono">
                              {firstCw ? `Starts CW${String(firstCw).padStart(2, "0")}` : "Not scheduled"}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            {activeWeeks.length > 0 ? (
                              <>
                                <div className="font-semibold text-foreground text-[11px] font-mono">
                                  CW{String(firstCw).padStart(2, "0")} → CW{String(lastCw).padStart(2, "0")}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  {activeWeeks.length} active {activeWeeks.length === 1 ? "week" : "weeks"}
                                </div>
                              </>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">No central schedule</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {activeWeeks.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 max-w-[280px]">
                                {activeWeeks.slice(0, 6).map((w) => (
                                  <span
                                    key={`${mName}-${w.date}`}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted border border-border/80 text-[10px] font-mono"
                                    title={`Week of ${w.date}: ${w.sections} sections`}
                                  >
                                    <span className="text-muted-foreground">CW{String(w.cw).padStart(2, "0")}:</span>
                                    <span className="font-bold text-foreground">{w.sections}s</span>
                                  </span>
                                ))}
                                {activeWeeks.length > 6 && (
                                  <span className="text-[10px] font-mono text-muted-foreground px-1">
                                    +{activeWeeks.length - 6} more wks
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-muted-foreground italic">
                                Pending weekly breakdown
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {isCustomSchedule ? (
                              <Badge variant="outline" className="text-[10px] bg-indigo-500/15 text-indigo-400 border-indigo-500/30 font-medium">
                                {capaAllocationMode === "split" ? "Split Allocation" : "Custom Schedule"}
                              </Badge>
                            ) : capaSchedule ? (
                              <Badge variant="outline" className="text-[10px] bg-emerald-500/15 text-emerald-400 border-emerald-500/30 font-medium">
                                ✓ Capa Baseline
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-[10px] text-muted-foreground border-border">
                                Standard
                              </Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dispatch Disclaimer Notice */}
            <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-200 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-blue-400 mt-0.5 shrink-0" />
              <div className="leading-relaxed">
                <span className="font-bold text-foreground">Irreversible Sourcing Action:</span> Upon confirmation, <strong className="text-foreground">{newRfqManufacturers.length} RFQs</strong> will be generated in the system with a 14-day quotation deadline. Each manufacturer will have access to their secure vendor portal to submit conversion bids.
              </div>
            </div>
          </div>

          <DialogFooter className="p-4 border-t border-border bg-muted/20 flex flex-row items-center justify-between shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsConfirmDispatchOpen(false)}
              className="h-8 text-xs border-border hover:bg-muted text-foreground"
            >
              ← Back & Edit
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={executeDispatchRfq}
              disabled={isSubmitting}
              className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-sm gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Clock className="h-3.5 w-3.5 animate-spin" />
                  Dispatching...
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Confirm & Dispatch ({newRfqManufacturers.length} RFQs)
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: STANDALONE TOWER LOG REQUEST CONFIRMATION */}
      <TowerLogisticsConfirmDialog
        open={isConfirmLogisticsOpen}
        onOpenChange={(open) => {
          setIsConfirmLogisticsOpen(open);
          if (!open && logisticsDispatchResult) {
            setLogisticsDispatchResult(null);
            setIsCreatingRfq(false);
            setShowSubmittedQuotesView(false);
            setShowTowerLogView(true);
          }
        }}
        projectName={newRfqProjectName}
        projectCode={selectedProject?.id || ""}
        country={selectedProject?.installationCountry || selectedProject?.country || ""}
        towerModel={newRfqModel || selectedProject?.model || ""}
        wtgQty={newRfqQty}
        originManufacturers={normalizeBaseManufacturerNames(newRfqManufacturers)}
        notes={logisticsRequestNotes}
        isSubmitting={isDispatchingLogistics}
        result={logisticsDispatchResult}
        onConfirm={executeDispatchLogisticsOnly}
        onCloseAfterSuccess={() => {
          setIsConfirmLogisticsOpen(false);
          setLogisticsDispatchResult(null);
          setLogisticsRequestNotes("");
          setIsCreatingRfq(false);
          setShowSubmittedQuotesView(false);
          setShowTowerLogView(true);
        }}
      />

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
                Back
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
            <DialogTitle>Award Offer</DialogTitle>
            <DialogDescription>
              Confirm the number of towers you wish to award to{" "}
              <strong>{splitAwardTarget?.manuName}</strong> for project{" "}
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
                Quantity:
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
              Cancel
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
                .reduce((sum, r) => sum + (r.qty || 0), 0);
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
                      <option value="No Asignado">Not Assigned</option>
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
                        available.
                      </p>
                    )}
                  </div>
                  {requireJustification && (
                    <div className="space-y-2 p-3 bg-red-950/20 border border-red-500/30 rounded-lg">
                      <label className="text-sm font-medium text-red-400">
                        Edit Justification (Required)
                      </label>
                      <Input
                        placeholder="Reason for change..."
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
              Cancel
            </Button>
            <Button
              className="bg-primary hover:bg-primary/90 text-white"
              disabled={Boolean(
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
                    .reduce((sum, r) => sum + (r.qty || 0), 0);
                  return editRfqData.qty > (proj?.qty || 18) - alreadyAwardedQty;
                })()
              )}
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
            <AlertDialogCancel onClick={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                confirmDialog.onConfirm();
                setConfirmDialog((prev) => ({ ...prev, open: false }));
              }}
            >
              {t("common.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* DIALOG 8: CONTRACT OVERRIDE JUSTIFICATION PROMPT */}
      <Dialog
        open={overridePrompt.open}
        onOpenChange={(open) => setOverridePrompt((prev) => ({ ...prev, open }))}
      >
        <DialogContent
          className="sm:max-w-[480px] bg-background border-border text-foreground z-[210]"
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-amber-400 mb-1">
              <ShieldAlert className="h-5 w-5" />
              <DialogTitle className="text-foreground">
                Override Pre-Allocated Contract
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground">
              Unlocking a reference contract breaks the standard commodity allocation. A formal governance notification will be dispatched to the Lead Commodity Buyer.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3 text-xs">
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Target Project:</span>
                <strong className="text-foreground">{newRfqProjectName || "Current Project"}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Commodity Component:</span>
                <Badge variant="outline" className="text-[10px] uppercase font-mono bg-background">
                  {overridePrompt.componentType}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Original Reference Contract:</span>
                <span className="font-mono text-primary font-bold">
                  {overridePrompt.originalContractId || "Default"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-foreground flex items-center justify-between">
                <span>Commercial / Operational Justification</span>
                <span className="text-[10px] text-amber-400 font-medium">Required for Audit</span>
              </label>
              <textarea
                rows={3}
                autoFocus
                value={overridePrompt.reason}
                onChange={(e) =>
                  setOverridePrompt((prev) => ({ ...prev, reason: e.target.value }))
                }
                placeholder="e.g. Primary supplier at 100% capacity; switching to backup spot agreement with approved lead time."
                className="w-full text-xs p-2.5 rounded-md bg-background border border-border text-foreground focus:ring-1 focus:ring-primary shadow-xs"
                required
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOverridePrompt((prev) => ({ ...prev, open: false }))}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!overridePrompt.reason.trim()}
              onClick={() => {
                overridePrompt.onConfirm(overridePrompt.reason.trim());
                setOverridePrompt((prev) => ({ ...prev, open: false, reason: "" }));
              }}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium"
            >
              Confirm Override & Record Audit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: REGISTER NEW DISCHARGE PORT TO MASTER CATALOG (OPTION 2) */}
      <Dialog open={isNewPortDialogOpen} onOpenChange={setIsNewPortDialogOpen}>
        <DialogContent className="sm:max-w-[440px] bg-card border-border text-foreground z-[300]">
          <DialogHeader className="space-y-1.5 pb-2 border-b border-border/60">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <Anchor className="h-4 w-4" />
              </div>
              <div>
                <DialogTitle className="text-sm font-bold text-foreground">
                  Register Qualified Delivery Port (Master Catalog)
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Add a new official discharge port to the Nordex delivery catalog.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveNewPort} className="space-y-3.5 pt-2">
            {newPortFormError && (
              <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{newPortFormError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                <span>Official Port Name</span>
                <span className="text-red-500">*</span>
              </label>
              <Input
                required
                autoFocus
                value={newPortForm.name}
                onChange={(e) => {
                  setNewPortForm((prev) => ({ ...prev, name: e.target.value }));
                  setNewPortFormError("");
                }}
                placeholder="e.g. Halifax Port, Bilbao, Rostock..."
                className="h-8 text-xs bg-background font-mono"
              />
              <p className="text-[10px] text-muted-foreground">
                Will be automatically formatted to standard title case.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <span>Country</span>
                  <span className="text-red-500">*</span>
                </label>
                <Input
                  required
                  value={newPortForm.country}
                  onChange={(e) => setNewPortForm((prev) => ({ ...prev, country: e.target.value }))}
                  placeholder="e.g. Canada, Spain, Germany..."
                  className="h-8 text-xs bg-background"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">
                  <span>Geographical Region</span>
                </label>
                <select
                  value={newPortForm.region}
                  onChange={(e) => setNewPortForm((prev) => ({ ...prev, region: e.target.value as any }))}
                  className="w-full h-8 text-xs bg-background rounded-md border border-border px-2 text-foreground"
                >
                  <option value="Europe">Europe</option>
                  <option value="North America">North America</option>
                  <option value="South America">South America</option>
                  <option value="Asia-Pacific">Asia-Pacific</option>
                  <option value="Other">Other / Global</option>
                </select>
              </div>
            </div>

            <DialogFooter className="pt-3 border-t border-border/60 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsNewPortDialogOpen(false)}
                className="text-xs h-8"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="text-xs h-8 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
              >
                Save & Select
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 9: CONTRACT MODIFICATIONS & AUDIT LOG DRAWER */}
      <Sheet open={showOverrideAuditDrawer} onOpenChange={setShowOverrideAuditDrawer}>
        <SheetContent className="w-[94vw] max-w-[940px] sm:max-w-[940px] h-full flex flex-col p-0 overflow-hidden bg-background border-l border-border text-foreground shadow-2xl">
          <SheetHeader className="px-6 py-4 border-b border-border bg-muted/20 flex flex-row items-center justify-between shrink-0 space-y-0">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <History className="h-5 w-5" />
              </div>
              <div>
                <SheetTitle className="text-base font-bold text-foreground">
                  Contract Modifications &amp; Audit Log
                </SheetTitle>
                <SheetDescription className="text-xs text-muted-foreground">
                  Traceability record of manual contract changes and their justifications across tower projects.
                </SheetDescription>
              </div>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              {overrideNotifications.length} Modifications
            </Badge>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {/* Search & Component Filter Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search project, user or justification..."
                    value={govSearchQuery}
                    onChange={(e) => setGovSearchQuery(e.target.value)}
                    className="h-7.5 pl-8 text-xs bg-background"
                  />
                </div>
                <div className="inline-flex p-0.5 bg-muted/60 rounded-lg border border-border/60 gap-0.5">
                  {[
                    { val: "all", label: "All" },
                    { val: "steel", label: "Steel" },
                    { val: "flanges", label: "Flanges" },
                    { val: "door_frames", label: "Door Frames" },
                    { val: "internals", label: "Internals" },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setGovComponentFilter(opt.val)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                        govComponentFilter === opt.val
                          ? "bg-background text-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Read-Only Contract Modifications Table */}
            {(() => {
              const formatContractRef = (id?: string | null, component?: string) => {
                if (!id) return "Default";
                const normComp = (component || "").toLowerCase().replace("-", "_");
                const category: "steel" | "flanges" | "doorframes" | "internals" | null =
                  normComp === "steel"
                    ? "steel"
                    : normComp === "flanges"
                      ? "flanges"
                      : normComp === "door_frames" || normComp === "doorframes"
                        ? "doorframes"
                        : normComp === "internals"
                          ? "internals"
                          : null;
                if (category) {
                  const resolved = resolveContractDisplayName(category, id);
                  if (resolved && resolved !== id) return resolved;
                }
                return id.length > 18 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
              };

              const filteredGov = overrideNotifications.filter((n) => {
                if (govComponentFilter !== "all") {
                  const normComp = (n.componentType || "").toLowerCase().replace("-", "_");
                  if (normComp !== govComponentFilter && !(govComponentFilter === "door_frames" && normComp === "doorframes")) {
                    return false;
                  }
                }
                if (govSearchQuery.trim()) {
                  const q = govSearchQuery.trim().toLowerCase();
                  const proj = (n.projectName || n.projectId || "").toLowerCase();
                  const reason = (n.reason || "").toLowerCase();
                  const buyer = (n.userEmail || "").toLowerCase();
                  if (!proj.includes(q) && !reason.includes(q) && !buyer.includes(q)) return false;
                }
                return true;
              });

              if (filteredGov.length === 0) {
                return (
                  <div className="text-center py-12 text-xs text-muted-foreground border rounded-xl bg-muted/10">
                    {overrideNotifications.length === 0
                      ? "No contract modifications recorded. All sourcing is using baseline pre-allocated contracts."
                      : "No modifications match the current filters."}
                  </div>
                );
              }

              return (
                <div className="border border-border rounded-xl overflow-hidden bg-card">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow className="border-b border-border hover:bg-transparent">
                        <TableHead className="text-[11px] font-semibold text-muted-foreground w-28">Component</TableHead>
                        <TableHead className="text-[11px] font-semibold text-muted-foreground">Project &amp; Date</TableHead>
                        <TableHead className="text-[11px] font-semibold text-muted-foreground">Contract Change (Orig ➔ New)</TableHead>
                        <TableHead className="text-[11px] font-semibold text-muted-foreground">Justification &amp; Modified By</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredGov.map((notif) => {
                        const compNorm = (notif.componentType || "").toLowerCase();
                        return (
                          <TableRow key={notif.id} className="text-xs border-b border-border/50 hover:bg-muted/30">
                            <TableCell className="py-2.5">
                              <Badge
                                variant="outline"
                                className={`text-[10px] font-mono uppercase ${
                                  compNorm === "steel"
                                    ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30"
                                    : compNorm === "flanges"
                                      ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30"
                                      : compNorm === "doorframes" || compNorm === "door_frames"
                                        ? "bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/30"
                                        : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                }`}
                              >
                                {notif.componentType}
                              </Badge>
                            </TableCell>
                            <TableCell className="py-2.5">
                              <div className="font-semibold text-foreground">{notif.projectName || notif.projectId}</div>
                              {(notif.rfqId || notif.manufacturerName) && (
                                <div className="text-[10px] text-primary font-mono">
                                  {[notif.rfqId, notif.manufacturerName].filter(Boolean).join(" · ")}
                                </div>
                              )}
                              <div className="text-[10px] text-muted-foreground font-mono">
                                {notif.createdAt ? new Date(notif.createdAt).toLocaleString() : "—"}
                              </div>
                            </TableCell>
                            <TableCell className="py-2.5">
                              <div className="flex flex-col gap-0.5 text-[11px]">
                                <span
                                  title={notif.originalContractId || "Default"}
                                  className="font-mono text-muted-foreground line-through truncate max-w-[230px]"
                                >
                                  {formatContractRef(notif.originalContractId, compNorm)}
                                </span>
                                <span
                                  title={notif.overriddenContractId || notif.newContractId || "Custom"}
                                  className="font-mono text-primary font-semibold truncate max-w-[230px]"
                                >
                                  ➔ {formatContractRef(notif.overriddenContractId || notif.newContractId || "Custom", compNorm)}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell className="py-2.5 max-w-[260px]">
                              <div className="italic text-foreground/90" title={notif.reason}>
                                &ldquo;{notif.reason || "No justification provided"}&rdquo;
                              </div>
                              <div className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-2 flex-wrap">
                                <span>
                                  Modified by: <span className="font-medium text-foreground">{notif.changedBy || notif.userEmail || "Conversion"}</span>
                                </span>
                                {notif.status && (
                                  <Badge
                                    variant="outline"
                                    className={`text-[9px] uppercase ${
                                      notif.status === "approved"
                                        ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                                        : notif.status === "rejected"
                                          ? "border-destructive/40 text-destructive"
                                          : "border-amber-500/40 text-amber-600 dark:text-amber-400"
                                    }`}
                                  >
                                    {notif.status}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              );
            })()}
          </div>

          <div className="p-4 border-t border-border bg-muted/20 flex justify-end shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowOverrideAuditDrawer(false)}
            >
              Close
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}

/** Read-only label/value pair used in the Steel Contract Details section. */
function SteelDetailItem({ label, value }: { label: string; value: string }): React.ReactElement {
  return (
    <div className="space-y-0.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-[13px] font-semibold text-foreground tabular-nums">{value}</div>
    </div>
  );
}

/** Editable field wrapper (label + control + hint) used in the Steel Additional Parameters section. */
function SteelField({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="space-y-1">
      <label className="text-[11px] font-medium text-muted-foreground">{label}</label>
      {children}
      <p className="text-[10.5px] text-muted-foreground/80 leading-tight">{hint}</p>
    </div>
  );
}
