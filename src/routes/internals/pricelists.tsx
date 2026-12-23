import { useState, useMemo, useRef, Fragment } from "react";
import { createFileRoute, useRouter, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Coins,
  DollarSign,
  TrendingDown,
  TrendingUp,
  FileSpreadsheet,
  Layers,
  Filter,
  Search,
  CheckCircle2,
  AlertCircle,
  Building2,
  Globe,
  Sliders,
  Sparkles,
  ArrowRight,
  Eye,
  Edit,
  Save,
  RefreshCw,
  Award,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Calculator,
  Download,
  Percent,
  Plus,
  Upload,
  Truck,
  LayoutGrid,
  Boxes,
  ListFilter,
  MapPin,
  FileCheck,
  Check,
  Wrench,
  MoreHorizontal,
  HelpCircle,
  Info,
  Clock,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  classifyLogisticsRegion,
  compareLogisticsRegions,
  extractLogisticsVariantLabel,
  parseFixedPackagingUsd,
  parseTsOnlyPackagingEur,
  simulateLogisticsContractCost,
  splitDestinationLabel,
  type LogisticsRegionGroup,
} from "@/lib/ladder-logistics";
import { cn, normalizeCountryOrSite, normalizeDestinationName } from "@/lib/utils";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  getInternalsPricelists,
  getMasterScheduleTowerNames,
  getInternalsPricelistDetails,
  getInternalsMarketIndices,
  updateInternalsMarketIndex,
  syncInternalsLiveFxRates,
  getInternalsComparisonMatrix,
  getInternalsPvoSimulation,
  importInternalsPricelistItems,
  previewInternalsPricelistDiff,
  updateInternalsPricelistItem,
  updateInternalsPricelistMeta,
  createInternalsPricelist,
  getInternalsTowerBom,
  getCategoryAliases,
  type PricelistHeader,
  type PricelistItem,
  type PricelistDiffItem,
  type PricelistDiffSummary,
  type MarketIndex,
  type ComparisonMatrixRow,
  type PvoSimulationResult,
} from "@/functions/internals-pricelists";
import { getInternalsSuppliers, getInternalsCategories } from "@/functions/internals-suppliers";
import {
  getInternalsLogisticsContracts,
  deleteInternalsLogisticsContract,
  updateInternalsLogisticsTransitTime,
  importInternalsLogisticsAgreements,
  previewInternalsLogisticsDiff,
  type LogisticsDiffItem,
  type LogisticsDiffSummary,
} from "@/functions/internals-logistics";
import type { InternalsComponentDef, InternalsLogisticsContract, InternalsLogisticsTier } from "@/lib/types";
import { filterLogisticsContractsByCategory } from "@/lib/internals-isolation";
import {
  buildMultiCountryTemplateSheetData,
  normalizeMatrixCountryName,
  parseMultiCountryPricelistRows,
} from "@/lib/internals-country-matrix";
import {
  buildTowerDoorTemplateSheetData,
  parseTowerDoorPricelistRows,
  type TowerDoorTemplateRowInput,
} from "@/lib/tower-door-variants";
import {
  SERVICE_LIFT_ADDONS,
  SERVICE_LIFT_NORMS,
  buildServiceLiftSupplierTemplateData,
  computeServiceLiftConfiguredPrice,
  parseServiceLiftSupplierTemplateRows,
  type ServiceLiftAddonKey,
  type ServiceLiftNormMode,
} from "@/lib/service-lift-configs";
import {
  FIRE_SYSTEM_OPTIONS,
  buildFireDetectionTemplateData,
  computeFireSystemConfiguredPrice,
  isFireDetectionCategory,
  isFireDetectionSheet,
  parseFireDetectionSheet,
  type FireSystemPriceConfig,
  type FireSystemSelection,
} from "@/lib/fire-detection-configs";
import {
  NANHUA_EXW_DESTINATION_KEY,
  NANHUA_LIGHTING_DESTINATIONS,
  TOWER_LIGHTING_COUNTRY_GROUPS,
  buildNanhuaLightingWorkbookSheets,
  buildWeidmullerLightingWorkbookSheet,
  buildWielandLightingWorkbookSheet,
  computeTowerLightingConfiguredPrice,
  isNanhuaLightingWorkbook,
  isNanhuaSupplier,
  isTowerLightingCategory,
  isWeidmullerLightingWorkbook,
  isWeidmullerSupplier,
  isWielandLightingWorkbook,
  isWielandSupplier,
  parseNanhuaLightingWorkbook,
  parseWeidmullerLightingWorkbook,
  parseWielandLightingWorkbook,
  resolveLightingDestinationKeyFromFilter,
  type TowerLightingIncotermMode,
  type TowerLightingPriceConfig,
  type TowerLightingVolumeTier,
} from "@/lib/tower-lighting-configs";
import {
  INTERNALS_COMPONENTS,
  INTERNALS_CATEGORIES,
  getInternalsComponentDestination,
  type InternalsLogisticsDestination,
} from "@/lib/types";

export const Route = createFileRoute("/internals/pricelists")({
  loader: async () => {
    const [pricelistsData, marketIndices, matrixData, suppliersData, towerBomData, pvoData, logisticsContractsData, componentDefs] = await Promise.all([
      getInternalsPricelists().catch(() => ({ pricelists: [], categories: [] })),
      getInternalsMarketIndices().catch(() => []),
      getInternalsComparisonMatrix({ data: { category: "Supply Cable (LV)", destinationRegion: "DE", roundFilter: "Latest / Final", groupBy: "tower" } }).catch(() => undefined),
      getInternalsSuppliers().catch(() => []),
      getInternalsTowerBom({ data: {} }).catch(() => []),
      getInternalsPvoSimulation({ data: { category: "Supply Cable (LV)" } }).catch(() => undefined),
      getInternalsLogisticsContracts().catch(() => []),
      getInternalsCategories().catch(() => [...INTERNALS_COMPONENTS]),
    ]);
    return {
      pricelists: Array.isArray(pricelistsData?.pricelists) ? pricelistsData.pricelists : [],
      categories: Array.isArray(pricelistsData?.categories) ? pricelistsData.categories : [],
      marketIndices: Array.isArray(marketIndices) ? marketIndices : [],
      matrix: matrixData,
      suppliers: Array.isArray(suppliersData) ? suppliersData : [],
      towerBom: Array.isArray(towerBomData) ? towerBomData : [],
      pvo: pvoData,
      logisticsContracts: Array.isArray(logisticsContractsData) ? logisticsContractsData : [],
      componentDefs: Array.isArray(componentDefs) && componentDefs.length > 0 ? componentDefs : [...INTERNALS_COMPONENTS],
    };
  },
  component: InternalsPriceListPage,
  head: () => ({
    meta: [
      { title: "Price List & Sourcing Benchmark — Internals | VEGA ERP" },
      { name: "description", content: "Component price lists, copper indexation, multi-round negotiation & Master Schedule PVO benchmarking." },
    ],
  }),
});

export const COMPONENT_ICON_MAP: Record<string, string> = {
  "Anchor Cage": "",
  "Supply Cable (LV)": "",
  "Power Cable (MV)": "",
  "Powercable Clamps": "",
  "Tower Bolts": "",
  "Service Lift": "",
  "Ladder": "",
  "Interior Mechanical Internals": "",
  "Network Cable": "",
  "Small Parts": "",
  "Tarpaulins": "",
  "Tower Door": "",
  "Tower Lighting": "",
  "Tower Aviation Light": "",
  "Damper": "",
};

const CATEGORY_NAMES_MAP: Record<string, string> = {
  "Anchor Cage": "Anchor Cage (Direct to Site)",
  "Supply Cable (LV)": "Supply Cable LV (To Tower Mfr)",
  "Power Cable (MV)": "Power Cable MV (Direct to Site)",
  "Powercable Clamps": "Powercable Clamps (To Tower Mfr)",
  "Tower Bolts": "Tower Bolts (Direct to Site)",
  "Service Lift": "Service Lift (To Tower Mfr)",
  "Ladder": "Ladder (To Tower Mfr)",
  "Interior Mechanical Internals": "Interior Mechanical Internals (To Tower Mfr)",
  "Network Cable": "Network Cable (To Tower Mfr)",
  "Small Parts": "Small Parts (To Tower Mfr)",
  "Tarpaulins": "Tarpaulins (To Tower Mfr)",
  "Tower Door": "Tower Door (To Tower Mfr)",
  "Tower Lighting": "Tower Lighting (To Tower Mfr)",
  "Tower Aviation Light": "Tower Aviation Light (To Tower Mfr)",
  "Damper": "Damper (Direct to Site)",
  "LV-Cables": "Supply Cable (LV)",
  "MV-Cables": "Power Cable (MV)",
  "Cable Clamps": "Powercable Clamps",
};

const DESTINATION_OPTIONS = [
  { value: "DE", label: "Germany (Rostock Hub)", flag: "🇩🇪" },
  { value: "ES", label: "Spain (Vicarli Hub)", flag: "🇪🇸" },
  { value: "DK", label: "Denmark (Esbjerg Hub)", flag: "🇩🇰" },
  { value: "PL", label: "Poland (Szczecin Hub)", flag: "🇵🇱" },
  { value: "PT", label: "Portugal", flag: "🇵🇹" },
  { value: "FR", label: "France", flag: "🇫🇷" },
  { value: "SE", label: "Sweden", flag: "🇸🇪" },
  { value: "TR", label: "Turkey (Izmir Hub)", flag: "🇹🇷" },
  { value: "CN", label: "China (Tianjin Hub)", flag: "🇨🇳" },
  { value: "US", label: "United States (Des Moines)", flag: "🇺🇸" },
  { value: "IN", label: "India (Chennai Hub)", flag: "🇮🇳" },
  { value: "BR", label: "Brazil", flag: "🇧🇷" },
];

function InternalsPriceListPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const loaderData = Route.useLoaderData();
  const safeInitialIndices = Array.isArray(loaderData?.marketIndices) ? loaderData.marketIndices : [];
  const allComponents: InternalsComponentDef[] =
    Array.isArray(loaderData?.componentDefs) && loaderData.componentDefs.length > 0
      ? loaderData.componentDefs
      : [...INTERNALS_COMPONENTS];
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters & Global State
  const [activeCategory, setActiveCategory] = useState<string>("Supply Cable (LV)");
  const [destinationFilter, setDestinationFilter] = useState<"ALL" | InternalsLogisticsDestination>("ALL");
  const [destRegion, setDestRegion] = useState<string>("DE");
  const [priceMatrixLayout, setPriceMatrixLayout] = useState<"suppliers" | "countries">("suppliers");
  const [roundFilter, setRoundFilter] = useState<string>("Latest / Final");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const viewMode = "tower";

  const handleCategoryChange = (cat: string) => {
    setActiveCategory(cat);
    setPriceMatrixLayout("suppliers");
  };

  const handleDestinationFilterChange = (dest: "ALL" | InternalsLogisticsDestination) => {
    setDestinationFilter(dest);
    if (dest !== "ALL") {
      const isCurrentInDest = allComponents.some(
        (c) => c.name === activeCategory && c.destination === dest
      );
      if (!isCurrentInDest) {
        const firstInDest = allComponents.find((c) => c.destination === dest);
        if (firstInDest) {
          handleCategoryChange(firstInDest.name);
        }
      }
    }
  };

  // Copper Rate State (Live Hedging Simulation)
  const [copperRateInput, setCopperRateInput] = useState<string>(
    safeInitialIndices.find((m) => m.id === "copper_lme")?.rate.toString() || "1245.55"
  );
  const [isEditingCopper, setIsEditingCopper] = useState(false);

  // Multi-Currency FX State (EUR/USD & EUR/CNY — e.g. Finework Anchor Cages)
  const [eurUsdInput, setEurUsdInput] = useState<string>(
    safeInitialIndices.find((m) => m.id === "eur_usd")?.rate.toString() || "1.16"
  );
  const [eurCnyInput, setEurCnyInput] = useState<string>(
    safeInitialIndices.find((m) => m.id === "eur_rmb")?.rate.toString() || "7.90"
  );
  const [isSavingFx, setIsSavingFx] = useState(false);
  const [isSyncingFx, setIsSyncingFx] = useState(false);
  const [expandedKitRows, setExpandedKitRows] = useState<Record<string, boolean>>({});
  const [anchorCageView, setAnchorCageView] = useState<"tower" | "fet">("tower");
  const [anchorCageRegion, setAnchorCageRegion] = useState<"INT" | "NAT">("INT");
  const [serviceLiftNorm, setServiceLiftNorm] = useState<ServiceLiftNormMode>("en81_44");
  const [serviceLiftAddons, setServiceLiftAddons] = useState<ServiceLiftAddonKey[]>([]);
  const [fireSystemSelection, setFireSystemSelection] = useState<FireSystemSelection>("both");
  const [lightingVolumeTier, setLightingVolumeTier] = useState<TowerLightingVolumeTier>("gte5");
  const [lightingIncotermMode, setLightingIncotermMode] = useState<TowerLightingIncotermMode>("DAP");
  const [lightingCountry, setLightingCountry] = useState<string>("Germany");
  const [lightingHubKey, setLightingHubKey] = useState<string | null>(null);

  const activeLightingCountryGroup = useMemo(
    () =>
      TOWER_LIGHTING_COUNTRY_GROUPS.find((g) => g.country === lightingCountry) ??
      TOWER_LIGHTING_COUNTRY_GROUPS[0],
    [lightingCountry]
  );

  const lightingDestinationKey = useMemo(
    () =>
      resolveLightingDestinationKeyFromFilter(
        lightingIncotermMode,
        lightingCountry,
        lightingHubKey
      ),
    [lightingIncotermMode, lightingCountry, lightingHubKey]
  );

  const handleSaveFxRates = async () => {
    const usd = Number(eurUsdInput);
    const cny = Number(eurCnyInput);
    if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(cny) || cny <= 0) {
      toast.error("Please enter valid positive EUR/USD and EUR/CNY exchange rates");
      return;
    }
    setIsSavingFx(true);
    try {
      await Promise.all([
        updateInternalsMarketIndex({ data: { id: "eur_usd", rate: usd } }),
        updateInternalsMarketIndex({ data: { id: "eur_rmb", rate: cny } }),
      ]);
      await queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      await queryClient.invalidateQueries({ queryKey: ["internals-market-indices"] });
      toast.success(`FX rates saved: 1 EUR = ${usd.toFixed(4)} USD · ${cny.toFixed(4)} CNY`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to update FX rates: ${msg}`);
    } finally {
      setIsSavingFx(false);
    }
  };

  const handleSyncLiveFx = async () => {
    setIsSyncingFx(true);
    try {
      const res = await syncInternalsLiveFxRates();
      setEurUsdInput(res.eurUsd.toFixed(4));
      setEurCnyInput(res.eurCny.toFixed(4));
      await queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      await queryClient.invalidateQueries({ queryKey: ["internals-market-indices"] });
      toast.success(`Synced live FX (${res.date}): 1 EUR = ${res.eurUsd.toFixed(4)} USD · ${res.eurCny.toFixed(4)} CNY`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`Could not sync live FX: ${msg}`);
    } finally {
      setIsSyncingFx(false);
    }
  };

  // Selected Pricelist Details Modal State
  const [selectedPricelistId, setSelectedPricelistId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingHollowPrice, setEditingHollowPrice] = useState<string>("");

  // SOW Dual Sourcing Sliders State (percentages summing to 100)
  const [sowLynxeo, setSowLynxeo] = useState<number>(54);
  const [sowFarEast, setSowFarEast] = useState<number>(46);

  // Excel Bulk Import Modal State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importSelectedSupplierId, setImportSelectedSupplierId] = useState<string>("");
  const [supplierValidationStatus, setSupplierValidationStatus] = useState<{
    status: "idle" | "valid" | "mismatch" | "unverified";
    message: string;
    conflictingSupplier?: string;
  }>({ status: "idle", message: "" });
  const [importPreviewItems, setImportPreviewItems] = useState<any[]>([]);
  const [importFileName, setImportFileName] = useState<string>("");
  const [importDetectedFormat, setImportDetectedFormat] = useState<string>("");
  const [importDetectedProductionWeeks, setImportDetectedProductionWeeks] = useState<number | null>(null);
  const [diffSummary, setDiffSummary] = useState<PricelistDiffSummary | null>(null);
  const [diffFilter, setDiffFilter] = useState<"all" | "changed" | "increased" | "decreased" | "new" | "unchanged">("all");
  const [isDiffConfirmed, setIsDiffConfirmed] = useState<boolean>(false);

  // Logistics Agreements Excel Bulk Import State
  const [isLogisticsImportModalOpen, setIsLogisticsImportModalOpen] = useState(false);
  const [logisticsImportSelectedSupplierId, setLogisticsImportSelectedSupplierId] = useState<string>("");
  const [logisticsSupplierValidationStatus, setLogisticsSupplierValidationStatus] = useState<{
    status: "idle" | "valid" | "mismatch" | "unverified";
    message: string;
    conflictingSupplier?: string;
  }>({ status: "idle", message: "" });
  const [logisticsImportPreviewAgreements, setLogisticsImportPreviewAgreements] = useState<any[]>([]);
  const [logisticsImportFileName, setLogisticsImportFileName] = useState<string>("");
  const [logisticsDiffSummary, setLogisticsDiffSummary] = useState<LogisticsDiffSummary | null>(null);
  const [logisticsDiffFilter, setLogisticsDiffFilter] = useState<"all" | "changed" | "increased" | "decreased" | "new" | "unchanged">("all");
  const [isLogisticsDiffConfirmed, setIsLogisticsDiffConfirmed] = useState<boolean>(false);
  const logisticsFileInputRef = useRef<HTMLInputElement>(null);

  // Create Pricelist Dialog State
  const [isNewPricelistOpen, setIsNewPricelistOpen] = useState(false);
  const [newPlCategory, setNewPlCategory] = useState<string>("Supply Cable (LV)");
  const [newPlSupplierId, setNewPlSupplierId] = useState("");
  const [newPlYear, setNewPlYear] = useState<number>(2027);
  const [newPlRound, setNewPlRound] = useState<string>("Round 2");
  const [newPlCurrency, setNewPlCurrency] = useState<string>("EUR");
  const [newPlIncoterm, setNewPlIncoterm] = useState<string>("EXW");
  const [newPlProductionTimeWeeks, setNewPlProductionTimeWeeks] = useState<string>("");
  const [newPlNotes, setNewPlNotes] = useState<string>("");

  // Inline Production Lead Time Editor (for Price List supplier columns)
  const [editingLeadTimePlId, setEditingLeadTimePlId] = useState<string | null>(null);
  const [editingLeadTimeVal, setEditingLeadTimeVal] = useState<string>("");

  // Inline Logistics Transit Time Editor (for Supplier → Destination routes)
  const [editingTransitId, setEditingTransitId] = useState<string | null>(null);
  const [editingTransitVal, setEditingTransitVal] = useState<string>("");

  // --- QUERIES ---
  const { data: pricelistsData, refetch: refetchPricelists } = useQuery({
    queryKey: ["internals-pricelists", activeCategory],
    queryFn: () => getInternalsPricelists(),
    initialData: loaderData?.pricelists
      ? { pricelists: loaderData.pricelists, categories: loaderData.categories || [] }
      : undefined,
  });

  const { data: marketIndices = safeInitialIndices, refetch: refetchIndices } = useQuery({
    queryKey: ["internals-market-indices"],
    queryFn: () => getInternalsMarketIndices(),
    initialData: safeInitialIndices,
  });

  const currentCopper = useMemo(() => {
    const list = Array.isArray(marketIndices) ? marketIndices : [];
    const idx = list.find((m) => m.id === "copper_lme");
    return idx ? idx.rate : 1245.55;
  }, [marketIndices]);

  const { data: matrixData, isFetching: isMatrixLoading, refetch: refetchMatrix } = useQuery({
    queryKey: ["internals-matrix", activeCategory, destRegion, currentCopper, roundFilter, viewMode, anchorCageView, anchorCageRegion],
    queryFn: () =>
      getInternalsComparisonMatrix({
        data: {
          category: activeCategory,
          destinationRegion: destRegion,
          copperRateOverride: currentCopper,
          normFilter: undefined,
          roundFilter: roundFilter,
          groupBy: viewMode,
          anchorCageView: activeCategory === "Anchor Cage" ? anchorCageView : undefined,
          anchorCageRegion: activeCategory === "Anchor Cage" ? anchorCageRegion : undefined,
        },
      }),
    initialData: loaderData?.matrix,
  });

  const { data: pvoData, isFetching: isPvoLoading, refetch: refetchPvo } = useQuery({
    queryKey: ["internals-pvo-sim", activeCategory, currentCopper, sowLynxeo, sowFarEast],
    queryFn: () =>
      getInternalsPvoSimulation({
        data: {
          category: activeCategory,
          copperRateOverride: currentCopper,
          allocations: {
            "Lynxeo": sowLynxeo / 100,
            "Far East Cable": sowFarEast / 100,
          },
        },
      }),
    initialData: loaderData?.pvo,
  });

  const { data: detailsData, isFetching: isDetailsLoading, refetch: refetchDetails } = useQuery({
    queryKey: ["internals-pricelist-details", selectedPricelistId],
    queryFn: () =>
      selectedPricelistId
        ? getInternalsPricelistDetails({ data: { pricelistId: selectedPricelistId } })
        : Promise.resolve({ header: null, items: [] }),
    enabled: !!selectedPricelistId,
  });

  const { data: towerBomData } = useQuery({
    queryKey: ["internals-tower-bom"],
    queryFn: () => getInternalsTowerBom({ data: {} }),
    initialData: loaderData?.towerBom,
  });

  const { data: dbSuppliers } = useQuery({
    queryKey: ["internals-suppliers-all"],
    queryFn: () => getInternalsSuppliers(),
    initialData: loaderData?.suppliers,
  });

  const { data: logisticsContracts = [] } = useQuery({
    queryKey: ["internals-logistics-contracts"],
    queryFn: () => getInternalsLogisticsContracts(),
    initialData: (loaderData as any).logisticsContracts || [],
  });

  const [activeMainTab, setActiveMainTab] = useState<"price_list" | "logistics">("price_list");
  const [logisticsSearch, setLogisticsSearch] = useState("");
  const [logisticsSelectedQty, setLogisticsSelectedQty] = useState<number>(6);
  const [logisticsViewMode, setLogisticsViewMode] = useState<"matrix" | "cards" | "registry">("matrix");
  const [logisticsRegionFilter, setLogisticsRegionFilter] = useState<"ALL" | LogisticsRegionGroup>("ALL");
  const [logisticsCountryFilter, setLogisticsCountryFilter] = useState<string>("ALL");
  const [logisticsTowerType, setLogisticsTowerType] = useState<"TS" | "TCS">("TS");
  const [logisticsUsdFxInput, setLogisticsUsdFxInput] = useState<string>(() => {
    const saved = safeInitialIndices.find((m) => m.id === "logistics_usd_eur");
    return saved && Number(saved.rate) > 0 ? String(saved.rate) : "";
  });
  const [isSavingLogisticsFx, setIsSavingLogisticsFx] = useState(false);

  const savedLogisticsUsdEur = useMemo<number | null>(() => {
    const idx = (marketIndices || safeInitialIndices).find((m) => m.id === "logistics_usd_eur");
    if (idx && Number(idx.rate) > 0) return Number(idx.rate);
    const parsed = Number(logisticsUsdFxInput);
    return logisticsUsdFxInput.trim() !== "" && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [marketIndices, safeInitialIndices, logisticsUsdFxInput]);

  const handleSaveLogisticsUsdFx = async () => {
    const rate = Number(logisticsUsdFxInput);
    if (!Number.isFinite(rate) || rate <= 0) {
      toast.error("Enter a valid positive EUR/USD exchange rate (e.g. 1.09)");
      return;
    }
    setIsSavingLogisticsFx(true);
    try {
      await updateInternalsMarketIndex({ data: { id: "logistics_usd_eur", rate } });
      await queryClient.invalidateQueries({ queryKey: ["internals-market-indices"] });
      toast.success(`Logistics FX saved: 1 EUR = ${rate.toFixed(4)} USD`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save FX rate";
      toast.error(msg);
    } finally {
      setIsSavingLogisticsFx(false);
    }
  };

  const relevantLogisticsContracts = useMemo(() => {
    if (!logisticsContracts) return [];
    const aliases = getCategoryAliases(activeCategory);
    const inherentDestType =
      getInternalsComponentDestination(activeCategory) === "Direct to Site"
        ? "direct_to_site"
        : "to_tower_manufacturer";

    // Get all supplier names associated with activeCategory
    const categorySupplierNames = new Set<string>();
    (dbSuppliers || []).forEach((s) => {
      if (s.categories && aliases.some((a) => s.categories?.includes(a))) {
        categorySupplierNames.add(s.name.trim().toLowerCase());
      }
    });

    (pricelistsData?.pricelists || []).forEach((pl) => {
      if (pl.category === activeCategory || aliases.includes(pl.category)) {
        categorySupplierNames.add(pl.supplierName.trim().toLowerCase());
      }
    });

    return filterLogisticsContractsByCategory({
      contracts: logisticsContracts as InternalsLogisticsContract[],
      activeCategory,
      inherentDestType,
      categorySupplierNames,
      searchQuery: logisticsSearch,
    });
  }, [logisticsContracts, dbSuppliers, pricelistsData?.pricelists, activeCategory, logisticsSearch]);

  const contractsBySupplier = useMemo(() => {
    const map = new Map<string, InternalsLogisticsContract[]>();
    for (const c of relevantLogisticsContracts) {
      const list = map.get(c.supplierName) || [];
      list.push(c);
      map.set(c.supplierName, list);
    }
    return map;
  }, [relevantLogisticsContracts]);

  const logisticsSuppliers = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        incoterms: string[];
        currency: string;
        exchangeRate: number;
        hasPackaging: boolean;
      }
    >();
    relevantLogisticsContracts.forEach((c) => {
      const incoterm = (c.incoterm || "DAP").toUpperCase();
      const contractHasPackaging =
        parseTsOnlyPackagingEur(c.notes) > 0 || parseFixedPackagingUsd(c.notes) > 0;
      const existing = map.get(c.supplierName);
      if (existing) {
        if (!existing.incoterms.includes(incoterm)) {
          existing.incoterms.push(incoterm);
        }
        if (contractHasPackaging) {
          existing.hasPackaging = true;
        }
      } else {
        map.set(c.supplierName, {
          name: c.supplierName,
          incoterms: [incoterm],
          currency: (c.currency || "EUR").toUpperCase(),
          exchangeRate: Number(c.exchangeRate) || 1.0,
          hasPackaging: contractHasPackaging,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [relevantLogisticsContracts]);

  const hasLogisticsScopeColumn = useMemo(() => {
    return relevantLogisticsContracts.some((c) => extractLogisticsVariantLabel(c) !== null);
  }, [relevantLogisticsContracts]);

  const hasLogisticsPackagingColumn = useMemo(() => {
    return logisticsSuppliers.some((s) => s.hasPackaging);
  }, [logisticsSuppliers]);

  const hasTsOnlyPackagingRoutes = useMemo(() => {
    return relevantLogisticsContracts.some((c) => parseTsOnlyPackagingEur(c.notes) > 0);
  }, [relevantLogisticsContracts]);

  const hasUsdLogisticsRoutes = useMemo(() => {
    return relevantLogisticsContracts.some((c) => (c.currency || "EUR").toUpperCase() === "USD");
  }, [relevantLogisticsContracts]);

  const logisticsDestinations = useMemo(() => {
    const map = new Map<
      string,
      {
        destName: string;
        country: string;
        region: LogisticsRegionGroup;
        contracts: InternalsLogisticsContract[];
      }
    >();
    relevantLogisticsContracts.forEach((c) => {
      const name = normalizeDestinationName(c.destinationName);
      if (!name) return;
      const existing = map.get(name);
      if (existing) {
        existing.contracts.push(c);
      } else {
        map.set(name, {
          destName: name,
          country: normalizeDestinationName(c.destinationCountry) || name,
          region: classifyLogisticsRegion(c),
          contracts: [c],
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      const regDiff = compareLogisticsRegions(a.region, b.region);
      if (regDiff !== 0) return regDiff;
      const countryDiff = a.country.localeCompare(b.country);
      if (countryDiff !== 0) return countryDiff;
      return a.destName.localeCompare(b.destName);
    });
  }, [relevantLogisticsContracts]);

  const logisticsRegionStats = useMemo(() => {
    const counts = new Map<LogisticsRegionGroup, number>();
    for (const item of logisticsDestinations) {
      counts.set(item.region, (counts.get(item.region) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => compareLogisticsRegions(a[0], b[0]))
      .map(([region, count]) => ({ region, count }));
  }, [logisticsDestinations]);

  const effectiveLogisticsRegionFilter = useMemo<"ALL" | LogisticsRegionGroup>(() => {
    if (logisticsRegionFilter === "ALL") return "ALL";
    return logisticsRegionStats.some((s) => s.region === logisticsRegionFilter)
      ? logisticsRegionFilter
      : "ALL";
  }, [logisticsRegionFilter, logisticsRegionStats]);

  const logisticsAvailableCountries = useMemo(() => {
    const set = new Set<string>();
    for (const item of logisticsDestinations) {
      if (effectiveLogisticsRegionFilter !== "ALL" && item.region !== effectiveLogisticsRegionFilter) continue;
      if (item.country) set.add(item.country);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [logisticsDestinations, effectiveLogisticsRegionFilter]);

  const effectiveLogisticsCountryFilter = useMemo(() => {
    if (logisticsCountryFilter === "ALL") return "ALL";
    return logisticsAvailableCountries.includes(logisticsCountryFilter)
      ? logisticsCountryFilter
      : "ALL";
  }, [logisticsCountryFilter, logisticsAvailableCountries]);

  const filteredLogisticsDestinationEntries = useMemo(() => {
    const q = logisticsSearch.toLowerCase().trim();
    return logisticsDestinations.filter((item) => {
      if (effectiveLogisticsRegionFilter !== "ALL" && item.region !== effectiveLogisticsRegionFilter) return false;
      if (effectiveLogisticsCountryFilter !== "ALL" && item.country !== effectiveLogisticsCountryFilter) return false;
      if (!q) return true;
      return (
        item.destName.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q)
      );
    });
  }, [logisticsDestinations, effectiveLogisticsRegionFilter, effectiveLogisticsCountryFilter, logisticsSearch]);

  const fineGrainedMaxTruckQty = useMemo<number | null>(() => {
    const visibleContracts = filteredLogisticsDestinationEntries.flatMap((e) => e.contracts);
    const source = visibleContracts.length > 0 ? visibleContracts : relevantLogisticsContracts;
    if (source.length === 0) return null;
    let maxTierMin = 0;
    let hasFineSchedule = false;
    for (const c of source) {
      const tiers = c.tiers || [];
      if (tiers.length >= 6) {
        hasFineSchedule = true;
        for (const t of tiers) {
          if (t.minQuantity > maxTierMin) maxTierMin = t.minQuantity;
        }
      }
    }
    return hasFineSchedule && maxTierMin > 0 ? maxTierMin : null;
  }, [filteredLogisticsDestinationEntries, relevantLogisticsContracts]);

  const logisticsVolumePresets = useMemo(() => {
    if (fineGrainedMaxTruckQty !== null && fineGrainedMaxTruckQty >= 24) {
      return [
        { label: "1", qty: 1 },
        { label: "4", qty: 4 },
        { label: "5", qty: 5 },
        { label: "6", qty: 6 },
        { label: "8", qty: 8 },
        { label: "10", qty: 10 },
        { label: "24", qty: 24 },
      ];
    }
    if (fineGrainedMaxTruckQty !== null && fineGrainedMaxTruckQty >= 20) {
      return [
        { label: "1", qty: 1 },
        { label: "4", qty: 4 },
        { label: "8", qty: 8 },
        { label: "12", qty: 12 },
        { label: "16", qty: 16 },
        { label: "20", qty: 20 },
        { label: "25 (20+)", qty: 25 },
      ];
    }
    if (fineGrainedMaxTruckQty !== null) {
      return [
        { label: "1", qty: 1 },
        { label: "2", qty: 2 },
        { label: "4", qty: 4 },
        { label: "6", qty: 6 },
        { label: "8", qty: 8 },
        { label: "12 (8+)", qty: 12 },
      ];
    }
    return [
      { label: "1 Tower", qty: 1 },
      { label: "3 Towers", qty: 3 },
      { label: "5 Towers", qty: 5 },
      { label: "10 Towers", qty: 10 },
      { label: "20+ Towers", qty: 20 },
    ];
  }, [fineGrainedMaxTruckQty]);

  const hasAnyLogisticsTransit = useMemo(() => {
    return relevantLogisticsContracts.some((c) => c.transitTimeWeeks !== null && c.transitTimeWeeks !== undefined);
  }, [relevantLogisticsContracts]);



  const categorySuppliers = useMemo(() => {
    if (!dbSuppliers) return [];
    const targetCat = newPlCategory || activeCategory;
    const aliases = getCategoryAliases(targetCat);
    const filtered = dbSuppliers.filter(
      (s) => s.categories && aliases.some((a) => s.categories?.includes(a))
    );
    return filtered.length > 0 ? filtered : dbSuppliers;
  }, [dbSuppliers, activeCategory, newPlCategory]);

  const suppliersForActiveCategory = useMemo(() => {
    if (!dbSuppliers) return [];
    const aliases = getCategoryAliases(activeCategory);
    return dbSuppliers.filter(
      (s) => s.categories && aliases.some((a) => s.categories?.includes(a))
    );
  }, [dbSuppliers, activeCategory]);

  // --- MUTATIONS ---
  const updateCopperMutation = useMutation({
    mutationFn: (newRate: number) =>
      updateInternalsMarketIndex({ data: { id: "copper_lme", rate: newRate } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-market-indices"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      queryClient.invalidateQueries({ queryKey: ["internals-pvo-sim"] });
      setIsEditingCopper(false);
      toast.success("LME copper rate updated and calculation refreshed.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error updating copper rate");
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: (data: { id: string; hollowPrice: number }) =>
      updateInternalsPricelistItem({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelist-details", selectedPricelistId] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setEditingItemId(null);
      toast.success("Base hollow price saved successfully.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error saving price");
    },
  });

  const createPricelistMutation = useMutation({
    mutationFn: (data: {
      supplierId?: string;
      supplierName: string;
      supplierCountry?: string;
      category: string;
      year: number;
      round: string;
      currency: string;
      productionTimeWeeks?: number | null;
      notes?: string;
    }) => createInternalsPricelist({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelists"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setIsNewPricelistOpen(false);
      setNewPlSupplierId("");
      setNewPlIncoterm("EXW");
      setNewPlProductionTimeWeeks("");
      setNewPlNotes("");
      toast.success("New price list created successfully.");
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Error creating price list";
      toast.error(msg);
    },
  });

  const updatePricelistLeadTimeMutation = useMutation({
    mutationFn: (data: { id: string; productionTimeWeeks: number | null }) =>
      updateInternalsPricelistMeta({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelists"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setEditingLeadTimePlId(null);
      setEditingLeadTimeVal("");
      toast.success("Production lead time updated.");
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Error updating production lead time";
      toast.error(msg);
    },
  });

  const updatePricelistIncotermMutation = useMutation({
    mutationFn: (data: { id: string; incoterm: string }) =>
      updateInternalsPricelistMeta({ data }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelists"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      toast.success(`Incoterm updated to ${vars.incoterm}.`);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Error updating Incoterm";
      toast.error(msg);
    },
  });

  const updateLogisticsTransitMutation = useMutation({
    mutationFn: (data: { id: string; transitTimeWeeks: number | null }) =>
      updateInternalsLogisticsTransitTime({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-logistics-contracts"] });
      setEditingTransitId(null);
      setEditingTransitVal("");
      toast.success("Transit time updated.");
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Error updating transit time";
      toast.error(msg);
    },
  });

  const renderTransitTimeEditor = (contractId: string, transitTimeWeeks: number | null | undefined) => {
    const saveTransit = () => {
      const trimmed = editingTransitVal.trim();
      const parsed = trimmed === "" ? null : parseInt(trimmed, 10);
      if (parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 52)) {
        toast.error("Enter a valid transit time in weeks (0–52).");
        return;
      }
      updateLogisticsTransitMutation.mutate({ id: contractId, transitTimeWeeks: parsed });
    };

    if (editingTransitId === contractId) {
      return (
        <div className="inline-flex items-center gap-1 bg-background border border-primary/40 rounded px-1 py-0.5">
          <Input
            type="number"
            min={0}
            max={52}
            placeholder="wks"
            value={editingTransitVal}
            onChange={(e) => setEditingTransitVal(e.target.value)}
            className="h-5 w-14 text-[10px] px-1 text-center font-mono"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") saveTransit();
              else if (e.key === "Escape") setEditingTransitId(null);
            }}
          />
          <button
            type="button"
            className="text-emerald-600 hover:text-emerald-700 p-0.5"
            title="Save transit time"
            disabled={updateLogisticsTransitMutation.isPending}
            onClick={saveTransit}
          >
            <Check className="w-3 h-3" />
          </button>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground p-0.5"
            title="Cancel"
            onClick={() => setEditingTransitId(null)}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      );
    }

    const hasVal = transitTimeWeeks !== null && transitTimeWeeks !== undefined;
    return (
      <button
        type="button"
        onClick={() => {
          setEditingTransitId(contractId);
          setEditingTransitVal(hasVal ? String(transitTimeWeeks) : "");
        }}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${hasVal
          ? "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
          : "bg-muted/40 text-muted-foreground border-dashed border-border hover:border-primary/50 hover:text-foreground"
          }`}
        title="Click to set transit time (weeks) for this supplier-to-destination route"
      >
        <Truck className="w-2.5 h-2.5 shrink-0" />
        {hasVal ? `Transit: ${transitTimeWeeks} wks` : "Set Transit"}
      </button>
    );
  };

  const previewDiffMutation = useMutation({
    mutationFn: (data: { supplierId: string; category: string; items: any[] }) =>
      previewInternalsPricelistDiff({ data }),
    onSuccess: (res: PricelistDiffSummary) => {
      setDiffSummary(res);
      setIsDiffConfirmed(false);
      setDiffFilter(res.updatedLines > 0 || res.newLines > 0 ? "changed" : "all");
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Error analyzing price differences: " + msg);
    },
  });

  const importItemsMutation = useMutation({
    mutationFn: (data: {
      pricelistId?: string;
      supplierId?: string;
      category?: string;
      productionTimeWeeks?: number | null;
      items: any[];
    }) =>
      importInternalsPricelistItems({ data }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelists"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      queryClient.invalidateQueries({ queryKey: ["internals-pricelist-details"] });
      setIsImportModalOpen(false);
      setImportPreviewItems([]);
      setImportFileName("");
      setImportDetectedFormat("");
      setImportDetectedProductionWeeks(null);
      setImportSelectedSupplierId("");
      setDiffSummary(null);
      setIsDiffConfirmed(false);
      setDiffFilter("all");
      setSupplierValidationStatus({ status: "idle", message: "" });
      const skippedCount = Array.isArray(res?.skippedUnmatchedTowers) ? res.skippedUnmatchedTowers.length : 0;
      toast.success(
        res?.message ||
          `Import completed: ${res.insertedCount} new lines, ${res.updatedCount} updated${
            skippedCount > 0 ? ` (${skippedCount} non-Master-Schedule towers excluded)` : ""
          }.`
      );
    },
    onError: (err: any) => {
      toast.error(err.message || "Error during import");
    },
  });

  const previewLogisticsDiffMutation = useMutation({
    mutationFn: (data: { supplierId?: string; supplierName: string; category?: string; agreements: any[] }) =>
      previewInternalsLogisticsDiff({ data }),
    onSuccess: (res: LogisticsDiffSummary) => {
      setLogisticsDiffSummary(res);
      setIsLogisticsDiffConfirmed(false);
      setLogisticsDiffFilter(res.updatedCount > 0 || res.newCount > 0 ? "changed" : "all");
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Error analyzing logistics rate differences: " + msg);
    },
  });

  const importLogisticsAgreementsMutation = useMutation({
    mutationFn: (data: { supplierId?: string; supplierName: string; category?: string; agreements: any[] }) =>
      importInternalsLogisticsAgreements({ data }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["internals-logistics-contracts"] });
      setIsLogisticsImportModalOpen(false);
      setLogisticsImportPreviewAgreements([]);
      setLogisticsImportFileName("");
      setLogisticsImportSelectedSupplierId("");
      setLogisticsDiffSummary(null);
      setIsLogisticsDiffConfirmed(false);
      setLogisticsDiffFilter("all");
      setLogisticsSupplierValidationStatus({ status: "idle", message: "" });
      toast.success(`Logistics import completed: ${res.insertedCount} new agreements, ${res.updatedCount} updated.`);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Error during logistics import: " + msg);
    },
  });

  // --- HANDLERS ---
  const handleSaveCopper = () => {
    const val = parseFloat(copperRateInput);
    if (isNaN(val) || val <= 0) {
      toast.error("Please enter a valid numeric value for copper.");
      return;
    }
    updateCopperMutation.mutate(val);
  };

  const handleCreatePricelist = () => {
    const sup =
      categorySuppliers.find((s) => s.id === newPlSupplierId) ||
      (dbSuppliers || []).find((s) => s.id === newPlSupplierId);
    if (!sup) {
      toast.error("Please select a valid supplier.");
      return;
    }
    const combinedNotes = newPlNotes
      ? `Incoterm: ${newPlIncoterm}. ${newPlNotes}`
      : `Incoterm: ${newPlIncoterm}`;

    const parsedProdWks =
      newPlProductionTimeWeeks.trim() === ""
        ? null
        : Math.max(0, Math.min(104, parseInt(newPlProductionTimeWeeks, 10)));

    createPricelistMutation.mutate({
      supplierId: sup.id,
      supplierName: sup.name,
      supplierCountry: sup.country || "Germany",
      category: newPlCategory || activeCategory,
      year: newPlYear,
      round: newPlRound,
      currency: newPlCurrency,
      productionTimeWeeks: Number.isNaN(parsedProdWks as number) ? null : parsedProdWks,
      notes: combinedNotes,
    });
  };

  // Excel File Parser for Bulk Quote Import
  const handleExcelFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!importSelectedSupplierId) {
      toast.warning("Please select a supplier first before uploading the Excel file.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setImportFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });

        const selectedSup = (dbSuppliers || []).find((s) => s.id === importSelectedSupplierId);
        const otherSups = (dbSuppliers || []).filter((s) => s.id !== importSelectedSupplierId);

        // Gather all searchable text from filename, sheet names, and first rows
        const textParts: string[] = [file.name.toLowerCase(), ...wb.SheetNames.map((s) => s.toLowerCase())];
        for (const sName of wb.SheetNames.slice(0, 5)) {
          const wsSample = wb.Sheets[sName];
          if (!wsSample) continue;
          const sampleRows: any[][] = XLSX.utils.sheet_to_json(wsSample, { header: 1 });
          for (let r = 0; r < Math.min(sampleRows.length, 15); r++) {
            if (sampleRows[r]) {
              textParts.push(JSON.stringify(sampleRows[r]).toLowerCase());
            }
          }
        }
        const fullSearchText = textParts.join(" ");

        const checkSupplierMention = (name: string): boolean => {
          const clean = name.toLowerCase().trim();
          if (!clean || clean.length < 3) return false;
          if (fullSearchText.includes(clean)) return true;
          const tokens = clean
            .split(/\s+/)
            .filter((t) => !["cable", "cables", "group", "co", "ltd", "gmbh", "sa", "sl", "ag", "se"].includes(t));
          if (tokens.length >= 2 && tokens.every((t) => fullSearchText.includes(t))) return true;
          if (tokens.length === 1 && tokens[0].length >= 5 && fullSearchText.includes(tokens[0])) return true;
          return false;
        };

        const conflictingSupplier = otherSups.find((s) => checkSupplierMention(s.name));
        const selectedMatches = selectedSup ? checkSupplierMention(selectedSup.name) : false;

        if (conflictingSupplier && !selectedMatches) {
          setSupplierValidationStatus({
            status: "mismatch",
            message: `Mismatch detected: This file references supplier "${conflictingSupplier.name}", but you selected "${selectedSup?.name}". Upload is blocked to prevent data corruption.`,
            conflictingSupplier: conflictingSupplier.name,
          });
          setImportPreviewItems([]);
          setDiffSummary(null);
          setIsDiffConfirmed(false);
          setImportDetectedFormat("");
          toast.error(`Supplier mismatch! File belongs to "${conflictingSupplier.name}", not "${selectedSup?.name}".`);
          if (fileInputRef.current) fileInputRef.current.value = "";
          return;
        }

        if (conflictingSupplier && selectedMatches) {
          setSupplierValidationStatus({
            status: "valid",
            message: `Verified: File matches "${selectedSup?.name}". (Note: Document also references "${conflictingSupplier.name}")`,
          });
        } else if (selectedMatches) {
          setSupplierValidationStatus({
            status: "valid",
            message: `Verified: Document matches "${selectedSup?.name}".`,
          });
        } else {
          setSupplierValidationStatus({
            status: "unverified",
            message: `Supplier name not explicitly found in file content. Please confirm this offer belongs to "${selectedSup?.name}".`,
          });
        }

        // Check if file is a multi-column clamp/hardware matrix (e.g. id-Technik Cable Clamps)
        let isClampMatrix = false;
        let targetSheetName = wb.SheetNames[0];

        for (const sName of wb.SheetNames) {
          const wsTest = wb.Sheets[sName];
          const testRows: any[][] = XLSX.utils.sheet_to_json(wsTest, { header: 1 });
          for (let r = 0; r < Math.min(testRows.length, 15); r++) {
            const rowStr = JSON.stringify(testRows[r] || []).toLowerCase();
            if (rowStr.includes("k 26/38") || rowStr.includes("k 50/75") || rowStr.includes("rubber-inlay")) {
              isClampMatrix = true;
              targetSheetName = sName;
              break;
            }
          }
          if (isClampMatrix) break;
        }

        if (!isClampMatrix) {
          const supClean = (selectedSup?.name || "").toLowerCase();
          const supSheet = wb.SheetNames.find(
            (s) =>
              (supClean.length >= 2 && s.toLowerCase().includes(supClean)) ||
              (s.trim().length >= 2 && supClean.startsWith(s.trim().toLowerCase())) ||
              (supClean.includes("hailo") && s.toLowerCase().includes("hailo")) ||
              (supClean.includes("prysmian") && s.toLowerCase().includes("prysmian")) ||
              (supClean.includes("lynxeo") && s.toLowerCase().includes("lynxeo"))
          );
          targetSheetName =
            wb.SheetNames.find(
              (s) =>
                s.toLowerCase() === "service_lift_prices" ||
                s.toLowerCase() === "tower_door_prices" ||
                s.toLowerCase() === "price_list" ||
                s.toLowerCase() === "master" ||
                s.toLowerCase() === "matrix_benchmark"
            ) ||
            supSheet ||
            wb.SheetNames.find((s) => s.toLowerCase().includes("27") || s.toLowerCase().includes("final")) ||
            wb.SheetNames[0];
        }

        const ws = wb.Sheets[targetSheetName];
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        const parsedItems: any[] = [];
        let detectedProdWeeks: number | null = null;

        const towerDoorParse =
          activeCategory === "Tower Door" && !isClampMatrix
            ? parseTowerDoorPricelistRows(rows, selectedSup?.incoterm || "EXW")
            : null;
        const serviceLiftParse =
          activeCategory === "Service Lift" && !isClampMatrix
            ? parseServiceLiftSupplierTemplateRows(rows, selectedSup?.incoterm || "FCA")
            : null;
        const isFireSheet =
          isFireDetectionCategory(activeCategory) && !isClampMatrix && isFireDetectionSheet(rows);
        const isNanhuaLightingWb =
          isTowerLightingCategory(activeCategory) &&
          !isClampMatrix &&
          isNanhuaLightingWorkbook(wb.SheetNames);
        const isWielandLightingWb =
          isTowerLightingCategory(activeCategory) &&
          !isClampMatrix &&
          !isNanhuaLightingWb &&
          isWielandLightingWorkbook(wb.SheetNames);
        const isWeidmullerLightingWb =
          isTowerLightingCategory(activeCategory) &&
          !isClampMatrix &&
          !isNanhuaLightingWb &&
          !isWielandLightingWb &&
          isWeidmullerLightingWorkbook(wb.SheetNames);
        const multiCountryParse =
          !isClampMatrix &&
          !isFireSheet &&
          !isNanhuaLightingWb &&
          !isWielandLightingWb &&
          !isWeidmullerLightingWb &&
          !(towerDoorParse && towerDoorParse.isTowerDoorFormat) &&
          !(serviceLiftParse && serviceLiftParse.isServiceLiftFormat)
            ? parseMultiCountryPricelistRows(rows)
            : null;

        if (isNanhuaLightingWb) {
          const workbookSheets = wb.SheetNames.map((sName) => ({
            sheetName: sName,
            rows: XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1 }) as unknown[][],
          }));
          const lightingRows = parseNanhuaLightingWorkbook(workbookSheets);
          setImportDetectedFormat(
            `Nanhua Tower Lighting (${lightingRows.length} Master Schedule towers · <5 & >=5 sets · EXW + FCA + 17 DAP TM routes)`
          );
          for (const lr of lightingRows) {
            const shortMatch = lr.towerModel.match(/\b((?:TCS|TS|TC|R)\d+(?:[.,]\d+)?[BN]?(?:-\d+(?:opt)?)?)\b/i);
            const shortCode = shortMatch ? shortMatch[1].toUpperCase() : lr.towerModel;
            parsedItems.push({
              towerModel: shortCode,
              fullTowerName: lr.towerModel,
              componentName: "Tower Lighting",
              sapCode: null,
              norm: "IEC",
              cuContentKg: 0,
              hollowPrice: lr.unitPrice,
              unitPriceExw: lr.lightingPrices.exwEur,
              quantity: 1,
              manufacturingSite: selectedSup?.country || "China",
              incoterm: lr.incoterm,
              lightingPrices: lr.lightingPrices,
            });
          }
        } else if (isWielandLightingWb) {
          const workbookSheets = wb.SheetNames.map((sName) => ({
            sheetName: sName,
            rows: XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1 }) as unknown[][],
          }));
          const wielandRows = parseWielandLightingWorkbook(workbookSheets);
          setImportDetectedFormat(
            `Wieland Tower Lighting (${wielandRows.length} Master Schedule towers · EXW + DAP DE/EU/TR/APAC factors · 1-4 / 5-9 / >=10 sets)`
          );
          for (const wr of wielandRows) {
            const shortMatch = wr.towerModel.match(/\b((?:TCS|TS|TC|R)\d+(?:[.,]\d+)?[BN]?(?:-\d+(?:opt)?)?)\b/i);
            const shortCode = shortMatch ? shortMatch[1].toUpperCase() : wr.towerModel;
            parsedItems.push({
              towerModel: shortCode,
              fullTowerName: wr.towerModel,
              componentName: "Tower Lighting",
              sapCode: null,
              norm: /\b60\s*HZ\b/i.test(wr.towerModel) ? "UL/CSA" : "IEC",
              cuContentKg: 0,
              hollowPrice: wr.unitPrice,
              unitPriceExw: wr.lightingPrices.exwEur,
              quantity: 1,
              manufacturingSite: selectedSup?.country || "Germany",
              incoterm: wr.incoterm,
              lightingPrices: wr.lightingPrices,
            });
          }
        } else if (isWeidmullerLightingWb) {
          const workbookSheets = wb.SheetNames.map((sName) => ({
            sheetName: sName,
            rows: XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1 }) as unknown[][],
          }));
          const weidmullerRows = parseWeidmullerLightingWorkbook(workbookSheets);
          setImportDetectedFormat(
            `Weidmüller Tower Lighting (${weidmullerRows.length} Master Schedule towers · DAP EU/TR, VN/ID/CN/KR, US/Canada)`
          );
          for (const wmr of weidmullerRows) {
            const shortMatch = wmr.towerModel.match(/\b((?:TCS|TS|TC|R)\d+(?:[.,]\d+)?[BN]?(?:-\d+(?:opt)?)?)\b/i);
            const shortCode = shortMatch ? shortMatch[1].toUpperCase() : wmr.towerModel;
            parsedItems.push({
              towerModel: shortCode,
              fullTowerName: wmr.towerModel,
              componentName: "Tower Lighting",
              sapCode: null,
              norm: /\b60\s*HZ\b/i.test(wmr.towerModel) ? "UL/CSA" : "IEC",
              cuContentKg: 0,
              hollowPrice: wmr.unitPrice,
              unitPriceExw: null,
              quantity: 1,
              manufacturingSite: selectedSup?.country || "Germany",
              incoterm: wmr.incoterm,
              lightingPrices: wmr.lightingPrices,
            });
          }
        } else if (isFireSheet) {
          const fireRows = parseFireDetectionSheet(rows, selectedSup?.incoterm || "EXW");
          setImportDetectedFormat(
            `Fire Detection & Extinction System (${fireRows.length} Master Schedule towers · Detection A + Extinction B + SAP-No.)`
          );
          for (const fr of fireRows) {
            parsedItems.push({
              towerModel: fr.towerModel,
              fullTowerName: fr.towerModel,
              componentName: "Fire Detection System",
              sapCode: fr.materialCode,
              norm: "IEC",
              cuContentKg: 0,
              hollowPrice: fr.unitPrice,
              unitPriceExw: fr.unitPrice,
              quantity: 1,
              manufacturingSite: selectedSup?.country || "Germany",
              incoterm: fr.incoterm,
              fireSystemPrices: fr.fireSystemPrices,
            });
          }
        } else if (serviceLiftParse && serviceLiftParse.isServiceLiftFormat) {
          setImportDetectedFormat(
            `Service Lift Configurations (${serviceLiftParse.items.length} Master Schedule towers · Standard / EN81-44 + Add-ons)`
          );
          for (const sl of serviceLiftParse.items) {
            const effectiveBase =
              sl.liftPrices.baseEn8144 ??
              sl.liftPrices.baseStandard ??
              sl.liftPrices.countryBases?.["United States"] ??
              sl.liftPrices.countryBases?.["Australia"] ??
              sl.liftPrices.countryBases?.["New Zealand"] ??
              0;
            parsedItems.push({
              towerModel: sl.towerModel,
              fullTowerName: sl.fullTowerName,
              componentName: "Service Lift",
              sapCode: null,
              norm: sl.liftPrices.baseEn8144 !== null ? "EN81-44" : "Standard",
              cuContentKg: 0,
              hollowPrice: effectiveBase,
              unitPriceExw: null,
              quantity: 1,
              manufacturingSite: selectedSup?.country || "Germany",
              incoterm: sl.incoterm,
              liftPrices: sl.liftPrices,
            });
          }
        } else if (towerDoorParse && towerDoorParse.isTowerDoorFormat) {
          setImportDetectedFormat(
            `Tower Door Variants (${towerDoorParse.items.length} canonical TS/TCS variants · ${
              towerDoorParse.detectedLayout === "vertical_template" ? "VEGA Template" : "Benchmark Matrix"
            })`
          );
          for (const td of towerDoorParse.items) {
            parsedItems.push({
              towerModel: td.variantCode,
              fullTowerName: td.canonicalLabel,
              componentName: "Tower Door",
              sapCode: null,
              norm: "IEC",
              cuContentKg: 0,
              hollowPrice: td.priceEur ?? 0,
              unitPriceExw: td.priceEur,
              quantity: 1,
              manufacturingSite: selectedSup?.country || "Germany",
              incoterm: td.incoterm,
              comments: td.availability === "not_available" ? "Not available" : null,
            });
          }
        } else if (multiCountryParse && multiCountryParse.isMultiCountryFormat) {
          setImportDetectedFormat(
            `Multi-Country Price Matrix (${multiCountryParse.countries.length} countries${
              multiCountryParse.skippedObsoleteCount > 0
                ? `, ${multiCountryParse.skippedObsoleteCount} obsolete excluded`
                : ""
            })`
          );
          for (const mc of multiCountryParse.items) {
            parsedItems.push({
              towerModel: mc.towerModel,
              fullTowerName: mc.fullTowerName,
              componentName: activeCategory,
              sapCode: mc.sapCode,
              norm: mc.norm,
              cuContentKg: 0,
              hollowPrice: mc.defaultPrice,
              quantity: 1,
              incoterm: mc.defaultIncoterm,
              salesPriceDapGermany: mc.countryPrices["Germany"]?.price ?? mc.defaultPrice,
              salesPriceDapSpain: mc.countryPrices["Spain"]?.price ?? null,
              salesPriceDapTurkey: mc.countryPrices["Turkey"]?.price ?? null,
              salesPriceDapChina: mc.countryPrices["China"]?.price ?? null,
              countryPrices: mc.countryPrices,
              productionTimeMinWeeks: mc.productionTimeMinWeeks,
              productionTimeMaxWeeks: mc.productionTimeMaxWeeks,
            });
          }
        } else if (isClampMatrix) {
          setImportDetectedFormat("Multi-Column Matrix (Cable Clamps / Modular Kits)");
          // --- FORMAT A: ID-TECHNIK MULTI-COLUMN CLAMP MATRIX ---
          let clampHeaderRowIdx = -1;
          for (let r = 0; r < Math.min(rows.length, 15); r++) {
            const rowStr = JSON.stringify(rows[r] || []).toLowerCase();
            if (rowStr.includes("k 26/38") || rowStr.includes("k 50/75")) {
              clampHeaderRowIdx = r;
              break;
            }
          }

          if (clampHeaderRowIdx >= 0) {
            const headerRow = rows[clampHeaderRowIdx] || [];
            let sapRowIdx = -1;
            for (let r = clampHeaderRowIdx + 1; r < Math.min(rows.length, clampHeaderRowIdx + 3); r++) {
              const rStr = JSON.stringify(rows[r] || []).toLowerCase();
              if (rStr.includes("sap") || rStr.includes("8012615") || rStr.includes("8021810")) {
                sapRowIdx = r;
                break;
              }
            }

            let priceRowIdx = -1;
            for (let r = clampHeaderRowIdx - 1; r >= 0; r--) {
              const rStr = JSON.stringify(rows[r] || []).toLowerCase();
              if (rStr.includes("2026") || rStr.includes("final") || rStr.includes("2027") || rStr.includes("until")) {
                priceRowIdx = r;
                break;
              }
            }

            const sapRow = sapRowIdx >= 0 ? rows[sapRowIdx] || [] : [];
            const priceRow = priceRowIdx >= 0 ? rows[priceRowIdx] || [] : [];

            interface ClampColDef {
              colIdx: number;
              name: string;
              sapCode: string | null;
              unitPrice: number;
            }
            const clampCols: ClampColDef[] = [];
            for (let c = 3; c < headerRow.length; c++) {
              const rawName = String(headerRow[c] || "").trim();
              if (!rawName || rawName.toLowerCase() === "total") continue;
              const sapVal = sapRow[c] ? String(sapRow[c]).trim() : null;
              const priceVal = priceRow[c] !== undefined && Number(priceRow[c]) > 0 ? Number(priceRow[c]) : 5.0;
              clampCols.push({
                colIdx: c,
                name: rawName,
                sapCode: sapVal,
                unitPrice: priceVal,
              });
            }

            const startRow = Math.max(clampHeaderRowIdx, sapRowIdx) + 1;
            for (let r = startRow; r < rows.length; r++) {
              const row = rows[r] || [];
              const bomDoc = row[1] ? String(row[1]).trim() : null;
              const tower = row[2] ? String(row[2]).trim() : "";
              if (!tower || tower.toLowerCase().includes("total") || tower.toLowerCase().includes("windchill")) continue;

              for (const col of clampCols) {
                const qty = Number(row[col.colIdx]) || 0;
                if (qty > 0) {
                  parsedItems.push({
                    towerModel: tower,
                    componentName: `Cable Clamp ${col.name}`,
                    sapCode: col.sapCode,
                    nxDoc: bomDoc,
                    norm: "Universal",
                    quantity: qty,
                    cuContentKg: 0,
                    hollowPrice: col.unitPrice,
                    salesPriceDapGermany: col.unitPrice,
                  });
                }
              }
            }
          }
        } else {
          setImportDetectedFormat("Standard Tabular (Cables / Fasteners by Column)");
          // --- FORMAT B: STANDARD COLUMNAR FORMAT (PETER HENNING / NORDEX BOM) ---
          let headerRowIdx = -1;
          for (let r = 0; r < Math.min(rows.length, 15); r++) {
            const cells = (rows[r] || [])
              .map((c: unknown) => String(c ?? "").trim().toLowerCase())
              .filter(Boolean);
            // Skip single-cell title/banner rows (e.g. "Nordex ERP — Official Price List Template")
            if (cells.length < 2) continue;

            const hasTowerOrItemCol = cells.some(
              (c) =>
                c.includes("tower model") ||
                c.includes("full tower") ||
                c === "tower" ||
                c === "torre" ||
                c.includes("modelo") ||
                c.includes("component") ||
                c.includes("material")
            );
            const hasPriceCol = cells.some(
              (c) =>
                c.includes("offered") ||
                c.includes("price") ||
                c.includes("precio") ||
                c.includes("hollow") ||
                c.includes("cost") ||
                c.includes("fca") ||
                c.includes("dap")
            );

            if (hasTowerOrItemCol && hasPriceCol) {
              headerRowIdx = r;
              break;
            }
          }

          if (headerRowIdx < 0) {
            // Fallback: find any multi-column header row with at least 2 recognized column keywords
            for (let r = 0; r < Math.min(rows.length, 15); r++) {
              const cells = (rows[r] || [])
                .map((c: unknown) => String(c ?? "").trim().toLowerCase())
                .filter(Boolean);
              if (cells.length < 2) continue;
              const matches = cells.filter(
                (c) =>
                  c.includes("tower") ||
                  c.includes("hollow") ||
                  c.includes("price") ||
                  c.includes("offered") ||
                  c.includes("material") ||
                  c.includes("component") ||
                  c.includes("incoterm")
              );
              if (matches.length >= 2) {
                headerRowIdx = r;
                break;
              }
            }
          }

          if (headerRowIdx < 0) headerRowIdx = 2;

          const parseExcelNumber = (val: unknown): number => {
            if (typeof val === "number") return Number.isFinite(val) ? val : 0;
            if (val === null || val === undefined) return 0;
            const cleaned = String(val).replace(/[^\d.,-]/g, "").trim();
            if (!cleaned) return 0;
            const lastComma = cleaned.lastIndexOf(",");
            const lastDot = cleaned.lastIndexOf(".");
            let normalized = cleaned;
            if (lastComma > lastDot) {
              // European format: 1.250,50 -> 1250.50
              normalized = cleaned.replace(/\./g, "").replace(",", ".");
            } else if (lastDot > lastComma) {
              // US format: 1,250.50 -> 1250.50
              normalized = cleaned.replace(/,/g, "");
            } else if (lastComma >= 0) {
              normalized = cleaned.replace(",", ".");
            }
            const parsed = parseFloat(normalized);
            return Number.isFinite(parsed) ? parsed : 0;
          };

          const headers = (rows[headerRowIdx] || []).map((h: any) => String(h || "").trim().toLowerCase());
          const fullTowerIdx = headers.findIndex(h => h.includes("full tower") || h.includes("full_tower") || h.includes("nombre completo"));
          const towerModelIdx = headers.findIndex(h => (h.includes("tower model") || h.includes("modelo") || h === "tower" || h === "torre") && !h.includes("full"));
          const categoryIdx = headers.findIndex(h => h.includes("category") || h.includes("categoría") || h.includes("commodity"));
          const nameIdx = headers.findIndex(h => h.includes("name") || h.includes("component") || h.includes("material") || h.includes("item"));
          const siteIdx = headers.findIndex(h => h.includes("site") || h.includes("plant") || h.includes("planta") || h.includes("manufacturing") || h.includes("fabri"));
          const incotermIdx = headers.findIndex(h => h.includes("incoterm"));
          const prodTimeIdx = headers.findIndex(h => h.includes("production time") || h.includes("prod time") || h.includes("lead time") || h.includes("leadtime"));
          const platformIdx = headers.findIndex(h => h.includes("platform") || h.includes("plataforma"));
          const commentsIdx = headers.findIndex(h => h.includes("comment") || h.includes("comentario") || h.includes("note") || h.includes("nota"));
          const sapIdx = headers.findIndex(h => h.includes("sap"));
          const nxIdx = headers.findIndex(h => h.includes("nx"));
          const normIdx = headers.findIndex(h => h.includes("norm"));
          const cuKgIdx = headers.findIndex(h => h.includes("cu-content") || h.includes("cu-zahl") || h.includes("cobre") || h.includes("cu content"));
          const hollowIdx = (() => {
            const directPriceIdx = headers.findIndex(
              (h) =>
                !h.includes("incoterm") &&
                (h.includes("offered") ||
                  h.includes("price") ||
                  h.includes("precio") ||
                  h.includes("hollow") ||
                  h.includes("cost") ||
                  h.includes("base"))
            );
            if (directPriceIdx >= 0) return directPriceIdx;
            return headers.findIndex((h) => !h.includes("incoterm") && h.includes("fca"));
          })();
          const qtyIdx = headers.findIndex(h => h === "qty" || h.includes("quantity") || h.includes("cant") || h.includes("unit") || h.includes("unidad"));
          const dapDEIdx = headers.findIndex(h => h.includes("dap de") || h.includes("deu/dnk") || h.includes("rostock"));
          const dapESIdx = headers.findIndex(h => h.includes("dap es") || h.includes("esp/prt") || h.includes("vicarli"));
          const dapTRIdx = headers.findIndex(h => h.includes("dap türkei") || h.includes("dap tur"));
          const dapCNIdx = headers.findIndex(h => h.includes("dap chn") || h.includes("dap china"));

          for (let r = headerRowIdx + 1; r < rows.length; r++) {
            const row = rows[r] || [];
            if (detectedProdWeeks === null && prodTimeIdx >= 0 && row[prodTimeIdx] !== undefined && row[prodTimeIdx] !== null && String(row[prodTimeIdx]).trim() !== "") {
              const pNum = Math.round(Number(String(row[prodTimeIdx]).replace(/[^0-9.]/g, "")));
              if (!Number.isNaN(pNum) && pNum >= 0 && pNum <= 104) {
                detectedProdWeeks = pNum;
              }
            }
            const fullTowerVal = fullTowerIdx >= 0 && row[fullTowerIdx] ? String(row[fullTowerIdx]).trim() : null;
            let towerModelVal = towerModelIdx >= 0 && row[towerModelIdx] ? String(row[towerModelIdx]).trim() : "";
            if (!towerModelVal && fullTowerVal) {
              towerModelVal = fullTowerVal;
            }
            if (!towerModelVal && !fullTowerVal) continue;

            const compNameVal = categoryIdx >= 0 && row[categoryIdx]
              ? String(row[categoryIdx]).trim()
              : (nameIdx >= 0 && row[nameIdx] ? String(row[nameIdx]).trim() : activeCategory);

            const siteVal = siteIdx >= 0 && row[siteIdx] ? normalizeCountryOrSite(String(row[siteIdx]).trim()) : null;
            const incotermVal = incotermIdx >= 0 && row[incotermIdx] ? String(row[incotermIdx]).trim().toUpperCase() : null;
            const platformVal = platformIdx >= 0 && row[platformIdx] ? String(row[platformIdx]).trim() : null;
            const commentsVal = commentsIdx >= 0 && row[commentsIdx] ? String(row[commentsIdx]).trim() : null;

            let parsedQty = 1;
            if (qtyIdx >= 0 && row[qtyIdx] !== undefined) {
              const qNum = parseFloat(String(row[qtyIdx]).replace(/[^0-9.]/g, ""));
              if (!isNaN(qNum) && qNum > 0) parsedQty = qNum;
            }

            const rawPrice = hollowIdx >= 0 && row[hollowIdx] !== undefined
              ? parseExcelNumber(row[hollowIdx])
              : 0;

            const dapDEVal = dapDEIdx >= 0 ? (parseExcelNumber(row[dapDEIdx]) || null) : (incotermVal === "DAP" && rawPrice > 0 ? rawPrice : null);
            const dapESVal = dapESIdx >= 0 ? (parseExcelNumber(row[dapESIdx]) || null) : null;
            const dapTRVal = dapTRIdx >= 0 ? (parseExcelNumber(row[dapTRIdx]) || null) : null;
            const dapCNVal = dapCNIdx >= 0 ? (parseExcelNumber(row[dapCNIdx]) || null) : null;

            // Skip empty / unpriced rows from downloaded templates
            if (rawPrice <= 0 && !dapDEVal && !dapESVal && !dapTRVal && !dapCNVal) {
              continue;
            }

            parsedItems.push({
              towerModel: towerModelVal || fullTowerVal || "Standard",
              fullTowerName: fullTowerVal,
              componentName: compNameVal || activeCategory,
              sapCode: sapIdx >= 0 && row[sapIdx] ? String(row[sapIdx]).trim() : null,
              nxDoc: nxIdx >= 0 && row[nxIdx] ? String(row[nxIdx]).trim() : null,
              norm: normIdx >= 0 && row[normIdx] ? String(row[normIdx]).trim() : "IEC",
              cuContentKg: cuKgIdx >= 0 ? Number(row[cuKgIdx]) || 0 : 0,
              hollowPrice: rawPrice,
              quantity: parsedQty,
              manufacturingSite: siteVal,
              incoterm: incotermVal,
              platform: platformVal,
              comments: commentsVal,
              salesPriceDapGermany: dapDEVal,
              salesPriceDapSpain: dapESVal,
              salesPriceDapTurkey: dapTRVal,
              salesPriceDapChina: dapCNVal,
            });
          }
        }

        setImportPreviewItems(parsedItems);
        setImportDetectedProductionWeeks(detectedProdWeeks);
        setIsDiffConfirmed(false);
        if (parsedItems.length === 0) {
          setDiffSummary(null);
          toast.warning(`No priced rows detected in "${targetSheetName}". Check that headers and prices are populated.`);
        } else {
          previewDiffMutation.mutate({
            supplierId: importSelectedSupplierId,
            category: activeCategory,
            items: parsedItems,
          });
          toast.info(`Excel parsed (${targetSheetName}): ${parsedItems.length} references processed.`);
        }
        if (fileInputRef.current) fileInputRef.current.value = "";
      } catch (err: any) {
        toast.error("Error processing Excel file: " + err.message);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleConfirmImport = () => {
    if (!importSelectedSupplierId) {
      toast.error("Please select a supplier first.");
      return;
    }
    if (supplierValidationStatus.status === "mismatch") {
      toast.error("Cannot import file: Supplier mismatch detected.");
      return;
    }
    if (importPreviewItems.length === 0) {
      toast.error("No valid lines to import.");
      return;
    }
    if (!isDiffConfirmed) {
      toast.warning("Please review the price updates and check the confirmation box to proceed.");
      return;
    }
    importItemsMutation.mutate({
      supplierId: importSelectedSupplierId,
      category: activeCategory,
      productionTimeWeeks: importDetectedProductionWeeks,
      items: importPreviewItems,
    });
  };

  const exportMultiCountryExcelFile = (supplierName: string, fileSuffix: "PriceList" | "Template") => {
    const sourceRows = matrixData?.rows || [];
    const countries = matrixData?.availableCountries || [];
    const supLower = supplierName.trim().toLowerCase();

    const templateData = buildMultiCountryTemplateSheetData({
      category: activeCategory,
      supplierName,
      countries,
      rows: sourceRows.map((r) => {
        const matchingQuote =
          Object.values(r.quotes || {}).find(
            (q) =>
              q.countryPrices &&
              Object.keys(q.countryPrices).length > 0 &&
              q.supplierName.trim().toLowerCase() === supLower
          ) ||
          Object.values(r.quotes || {}).find((q) => q.countryPrices && Object.keys(q.countryPrices).length > 0);
        return {
          fullTowerName: r.fullTowerName || r.towerModel,
          sapCode: r.sapCode,
          norm: r.norm,
          productionTimeMinWeeks: r.productionTimeMinWeeks ?? null,
          productionTimeMaxWeeks: r.productionTimeMaxWeeks ?? null,
          countryPrices: matchingQuote?.countryPrices || {},
        };
      }),
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(templateData.priceListRows);
    ws["!cols"] = templateData.columnWidths;
    // Apply 2-decimal number format to all country price cells (rows 5+, cols E+)
    const range = XLSX.utils.decode_range(ws["!ref"] || "A1");
    for (let r = 4; r <= range.e.r; r++) {
      for (let c = 4; c <= range.e.c; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const cell = ws[addr];
        if (cell && typeof cell.v === "number") {
          cell.z = "#,##0.00";
        }
      }
    }
    XLSX.utils.book_append_sheet(wb, ws, "Price_List");

    const wsGuide = XLSX.utils.aoa_to_sheet(templateData.instructionRows);
    wsGuide["!cols"] = [{ wch: 30 }, { wch: 88 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

    const safeSupName = supplierName.replace(/[^a-zA-Z0-9]/g, "_");
    const safeCatName = activeCategory.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_${safeCatName}_${fileSuffix}.xlsx`);
    toast.success(
      `Excel downloaded for ${supplierName} (${sourceRows.length} towers × ${countries.length || 15} countries, ready to edit and re-upload).`
    );
  };

  const exportTowerDoorExcelFile = (
    supplierName: string,
    incoterm: string | null | undefined,
    fileSuffix: "PriceList" | "Template"
  ) => {
    const sourceRows = matrixData?.rows || [];
    const supLower = supplierName.trim().toLowerCase();
    const existingByCode = new Map<string, TowerDoorTemplateRowInput>();

    for (const r of sourceRows) {
      if (!r.towerDoorMeta) continue;
      const matchingQuote =
        Object.values(r.quotes || {}).find((q) => q.supplierName.trim().toLowerCase() === supLower) ||
        undefined;
      if (matchingQuote) {
        const isNotAvail = matchingQuote.availability === "not_available" || matchingQuote.landedDap <= 0;
        existingByCode.set(r.towerDoorMeta.code, {
          variantCode: r.towerDoorMeta.code,
          priceEur: isNotAvail ? null : matchingQuote.landedDap,
          availability: isNotAvail ? "not_available" : "available",
          incoterm: matchingQuote.incoterm || incoterm || "EXW",
        });
      }
    }

    const templateData = buildTowerDoorTemplateSheetData({
      supplierName,
      incoterm: incoterm || "EXW",
      existingByCode,
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(templateData.sheetRows);
    ws["!cols"] = templateData.columnWidths;
    const range = XLSX.utils.decode_range(ws["!ref"] || "A1");
    for (let r = 3; r <= range.e.r; r++) {
      const addr = XLSX.utils.encode_cell({ r, c: 7 });
      const cell = ws[addr];
      if (cell && typeof cell.v === "number") {
        cell.z = "#,##0.00";
      }
    }
    XLSX.utils.book_append_sheet(wb, ws, "Tower_Door_Prices");

    const wsGuide = XLSX.utils.aoa_to_sheet(templateData.instructionRows);
    wsGuide["!cols"] = [{ wch: 28 }, { wch: 88 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

    const safeSupName = supplierName.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_Tower_Door_${fileSuffix}.xlsx`);
    toast.success(`Tower Door Excel downloaded for ${supplierName} (14 canonical TS & TCS variants, ready to edit and re-upload).`);
  };

  const exportServiceLiftSupplierExcel = (
    supplierName: string,
    incoterm: string | null | undefined,
    fileSuffix: "PriceList" | "Template"
  ) => {
    const sourceRows = matrixData?.rows || [];
    const supLower = supplierName.trim().toLowerCase();

    const templateData = buildServiceLiftSupplierTemplateData({
      supplierName,
      incoterm: incoterm || "FCA",
      rows: sourceRows.map((r) => {
        const matchingQuote = Object.values(r.quotes || {}).find(
          (q) => q.supplierName.trim().toLowerCase() === supLower
        );
        return {
          fullTowerName: r.fullTowerName || r.towerModel,
          incoterm: matchingQuote?.incoterm || incoterm || "FCA",
          liftPrices: matchingQuote?.liftPrices ?? null,
        };
      }),
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(templateData.sheetRows);
    ws["!cols"] = templateData.columnWidths;
    const range = XLSX.utils.decode_range(ws["!ref"] || "A1");
    for (let r = 3; r <= range.e.r; r++) {
      for (let c = 2; c <= 9; c++) {
        const addr = XLSX.utils.encode_cell({ r, c });
        const cell = ws[addr];
        if (cell && typeof cell.v === "number") {
          cell.z = "#,##0.00";
        }
      }
    }
    XLSX.utils.book_append_sheet(wb, ws, "Service_Lift_Prices");

    const wsGuide = XLSX.utils.aoa_to_sheet(templateData.instructionRows);
    wsGuide["!cols"] = [{ wch: 36 }, { wch: 88 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

    const safeSupName = supplierName.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_Service_Lift_${fileSuffix}.xlsx`);
    toast.success(
      `Service Lift Excel downloaded for ${supplierName} (${sourceRows.length} Master Schedule towers, ready to edit and re-upload).`
    );
  };

  const exportFireDetectionSupplierExcel = async (
    supplierName: string,
    incoterm: string | null | undefined,
    fileSuffix: "PriceList" | "Template"
  ) => {
    const existingRows = matrixData?.rows || [];
    const supLower = supplierName.trim().toLowerCase();
    let templateRows: Array<{
      towerModel: string;
      incoterm: string;
      fireSystemPrices: FireSystemPriceConfig | null;
    }> = [];

    if (existingRows.length > 0) {
      templateRows = existingRows.map((r) => {
        const matchingQuote = Object.values(r.quotes || {}).find(
          (q) => q.supplierName.trim().toLowerCase() === supLower
        );
        return {
          towerModel: r.fullTowerName || r.towerModel,
          incoterm: matchingQuote?.incoterm || incoterm || "EXW",
          fireSystemPrices: matchingQuote?.fireSystemPrices ?? null,
        };
      });
    } else {
      const msTowers = await getMasterScheduleTowerNames().catch(() => [] as string[]);
      templateRows = msTowers.map((tower) => ({
        towerModel: tower,
        incoterm: incoterm || "EXW",
        fireSystemPrices: null,
      }));
    }

    const sheetRows = buildFireDetectionTemplateData({
      supplierName,
      defaultIncoterm: incoterm || "EXW",
      rows: templateRows,
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws["!cols"] = [
      { wch: 46 },
      { wch: 12 },
      { wch: 24 },
      { wch: 26 },
      { wch: 24 },
      { wch: 26 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Fire_Detection_Extinction");

    const wsGuide = XLSX.utils.aoa_to_sheet([
      ["VEGA Fire Detection & Extinction System Template Guide", ""],
      ["Full Tower", "Exact Master Schedule tower name (do not rename)."],
      ["Incoterm", "Standard ICC code (default: EXW)."],
      ["SAP-No. (Fire Detection)", "SAP material number for Cable A (Fire Detection System)."],
      ["Fire Detection System (EUR)", "Unit price in EUR for Cable A (leave blank if not offered)."],
      ["SAP-No. (Fire Extinction)", "SAP material number for Cable B (Fire Extinction System)."],
      ["Fire Extinction System (EUR)", "Unit price in EUR for Cable B (leave blank if not offered)."],
    ]);
    wsGuide["!cols"] = [{ wch: 30 }, { wch: 76 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

    const safeSupName = supplierName.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_Fire_Detection_Extinction_${fileSuffix}.xlsx`);
    toast.success(
      `Fire Detection & Extinction Excel downloaded for ${supplierName} (${templateRows.length} Master Schedule towers, EXW, A + B + SAP-No.).`
    );
  };

  const exportNanhuaLightingExcel = async (
    supplierName: string,
    fileSuffix: "Template" | "PriceList" = "Template"
  ) => {
    const existingRows = matrixData?.rows || [];
    const supLower = supplierName.trim().toLowerCase();
    let templateRows: Array<{
      towerModel: string;
      lightingPrices: TowerLightingPriceConfig | null;
    }> = [];

    const nanhuaRows = existingRows.filter((r) =>
      Object.values(r.quotes || {}).some(
        (q) => q.supplierName.trim().toLowerCase() === supLower && Boolean(q.lightingPrices)
      )
    );

    if (nanhuaRows.length > 0) {
      templateRows = nanhuaRows.map((r) => {
        const matchingQuote = Object.values(r.quotes || {}).find(
          (q) => q.supplierName.trim().toLowerCase() === supLower
        );
        return {
          towerModel: r.fullTowerName || r.towerModel,
          lightingPrices: matchingQuote?.lightingPrices ?? null,
        };
      });
    } else {
      const msTowers = await getMasterScheduleTowerNames().catch(() => [] as string[]);
      templateRows = msTowers.map((tower) => ({
        towerModel: tower,
        lightingPrices: null,
      }));
    }

    const sheets = buildNanhuaLightingWorkbookSheets({
      supplierName,
      rows: templateRows,
    });

    const wb = XLSX.utils.book_new();
    for (const s of sheets) {
      const ws = XLSX.utils.aoa_to_sheet(s.rows);
      ws["!cols"] = [
        { wch: 46 },
        { wch: 14 },
        ...NANHUA_LIGHTING_DESTINATIONS.map(() => ({ wch: 24 })),
      ];
      XLSX.utils.book_append_sheet(wb, ws, s.sheetName);
    }

    const wsGuide = XLSX.utils.aoa_to_sheet([
      ["VEGA Tower Lighting (Nanhua) Template Guide", ""],
      ["Nanhua_Less_Than_5", "Unit prices in EUR for projects with fewer than 5 towers (< 5 sets)."],
      ["Nanhua_5_Plus", "Unit prices in EUR for projects with 5 or more towers (>= 5 sets)."],
      ["EXW (EUR)", "Flat EXW base material price (applies equally to <5 and >=5 sets)."],
      ["FCA / DAP Columns", "Prices by Country and Tower Manufacturer in EUR. Row 3 specifies Lead Time (days)."],
      ["FX Reference", "Indonesia Kenertec USD quotes are normalized to EUR at 1 EUR = 7.87 CNY / 1 USD = 6.80 CNY."],
    ]);
    wsGuide["!cols"] = [{ wch: 26 }, { wch: 84 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

    const safeSupName = supplierName.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_Tower_Lighting_${fileSuffix}.xlsx`);
    toast.success(
      `Nanhua Tower Lighting Excel downloaded (${templateRows.length} Master Schedule towers · <5 & >=5 sets).`
    );
  };

  const exportWielandLightingExcel = async (
    supplierName: string,
    fileSuffix: "Template" | "PriceList" = "Template"
  ) => {
    const existingRows = matrixData?.rows || [];
    const supLower = supplierName.trim().toLowerCase();
    let templateRows: Array<{
      towerModel: string;
      lightingPrices: TowerLightingPriceConfig | null;
    }> = [];

    const wielandRows = existingRows.filter((r) =>
      Object.values(r.quotes || {}).some(
        (q) => q.supplierName.trim().toLowerCase() === supLower && Boolean(q.lightingPrices)
      )
    );

    if (wielandRows.length > 0) {
      templateRows = wielandRows.map((r) => {
        const matchingQuote = Object.values(r.quotes || {}).find(
          (q) => q.supplierName.trim().toLowerCase() === supLower
        );
        return {
          towerModel: r.fullTowerName || r.towerModel,
          lightingPrices: matchingQuote?.lightingPrices ?? null,
        };
      });
    } else {
      const msTowers = await getMasterScheduleTowerNames().catch(() => [] as string[]);
      templateRows = msTowers.map((tower) => ({
        towerModel: tower,
        lightingPrices: null,
      }));
    }

    const sheetDef = buildWielandLightingWorkbookSheet({
      supplierName,
      rows: templateRows,
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(sheetDef.rows);
    ws["!cols"] = [
      { wch: 46 },
      { wch: 14 },
      { wch: 20 },
      { wch: 20 },
      { wch: 24 },
      { wch: 24 },
      { wch: 24 },
      { wch: 26 },
      { wch: 26 },
      { wch: 26 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, sheetDef.sheetName);

    const wsGuide = XLSX.utils.aoa_to_sheet([
      ["VEGA Tower Lighting (Wieland) Template Guide", ""],
      ["Full Tower", "Exact Master Schedule tower name (do not rename)."],
      ["EXW (EUR)", "Base EXW unit price in EUR per tower."],
      ["DAP DE Truck (+0%)", "EXW x 1.00 (Germany)."],
      ["DAP EU Truck (+3%)", "EXW x 1.03 (Spain, Portugal, Denmark, Poland, Italy, Greece)."],
      ["DAP TR Truck", "1-4 sets: EXW x 1.12 (+12%) | 5-9 sets: EXW x 1.09 (+9%) | >=10 sets: EXW x 1.06 (+6%)."],
      ["DAP APAC/CN/US Seafreight", "1-4 sets: EXW x 1.15 (+15%) | 5-9 sets: EXW x 1.12 (+12%) | >=10 sets: EXW x 1.10 (+10%)."],
      ["Auto-calculation", "If DAP columns are left blank, VEGA automatically computes them from EXW x factor on upload."],
    ]);
    wsGuide["!cols"] = [{ wch: 28 }, { wch: 84 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

    const safeSupName = supplierName.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_Tower_Lighting_${fileSuffix}.xlsx`);
    toast.success(
      `Wieland Tower Lighting Excel downloaded (${templateRows.length} Master Schedule towers · EXW + DAP factors).`
    );
  };

  const exportWeidmullerLightingExcel = async (
    supplierName: string,
    fileSuffix: "Template" | "PriceList" = "Template"
  ) => {
    const existingRows = matrixData?.rows || [];
    const supLower = supplierName.trim().toLowerCase();
    let templateRows: Array<{
      towerModel: string;
      lightingPrices: TowerLightingPriceConfig | null;
    }> = [];

    const wmRows = existingRows.filter((r) =>
      Object.values(r.quotes || {}).some(
        (q) => q.supplierName.trim().toLowerCase() === supLower && Boolean(q.lightingPrices)
      )
    );

    if (wmRows.length > 0) {
      templateRows = wmRows.map((r) => {
        const matchingQuote = Object.values(r.quotes || {}).find(
          (q) => q.supplierName.trim().toLowerCase() === supLower
        );
        return {
          towerModel: r.fullTowerName || r.towerModel,
          lightingPrices: matchingQuote?.lightingPrices ?? null,
        };
      });
    } else {
      const msTowers = await getMasterScheduleTowerNames().catch(() => [] as string[]);
      templateRows = msTowers.map((tower) => ({
        towerModel: tower,
        lightingPrices: null,
      }));
    }

    const sheetDef = buildWeidmullerLightingWorkbookSheet({
      supplierName,
      rows: templateRows,
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(sheetDef.rows);
    ws["!cols"] = [{ wch: 46 }, { wch: 22 }, { wch: 26 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, ws, sheetDef.sheetName);

    const wsGuide = XLSX.utils.aoa_to_sheet([
      ["VEGA Tower Lighting (Weidmüller) Template Guide", ""],
      ["Full Tower", "Exact Master Schedule tower name (do not rename)."],
      ["DAP EU / TR (EUR)", "Flat DAP price in EUR for Europe (DE, ES, PT, DK, PL, IT, GR) and Turkey."],
      ["DAP VN / ID / CN / KR (EUR)", "Flat DAP price in EUR for Vietnam, Indonesia, China, and South Korea."],
      ["DAP US / Canada (EUR)", "Flat DAP price in EUR for United States / Canada."],
      ["Volume & Terms", "Flat across volume tiers (1-4 / 5-9 / >=10 sets). DAP only (no EXW/FCA)."],
    ]);
    wsGuide["!cols"] = [{ wch: 28 }, { wch: 80 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, "Instructions");

    const safeSupName = supplierName.replace(/[^a-zA-Z0-9]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_Tower_Lighting_${fileSuffix}.xlsx`);
    toast.success(
      `Weidmüller Tower Lighting Excel downloaded (${templateRows.length} Master Schedule towers · DAP EU/TR, APAC, US/CA).`
    );
  };

  const handleDownloadSupplierTemplate = () => {
    if (!importSelectedSupplierId) {
      toast.warning("Please select a supplier first.");
      return;
    }
    const sup = (dbSuppliers || []).find((s) => s.id === importSelectedSupplierId);
    if (!sup) {
      toast.error("Supplier not found.");
      return;
    }

    if (activeCategory === "Tower Door") {
      exportTowerDoorExcelFile(sup.name, sup.incoterm || "EXW", "Template");
      return;
    }

    if (activeCategory === "Service Lift") {
      exportServiceLiftSupplierExcel(sup.name, sup.incoterm || "FCA", "Template");
      return;
    }

    if (isFireDetectionCategory(activeCategory)) {
      void exportFireDetectionSupplierExcel(sup.name, sup.incoterm || "EXW", "Template");
      return;
    }

    if (isTowerLightingCategory(activeCategory) && isNanhuaSupplier(sup.name)) {
      void exportNanhuaLightingExcel(sup.name, "Template");
      return;
    }

    if (isTowerLightingCategory(activeCategory) && isWielandSupplier(sup.name)) {
      void exportWielandLightingExcel(sup.name, "Template");
      return;
    }

    if (isTowerLightingCategory(activeCategory) && isWeidmullerSupplier(sup.name)) {
      void exportWeidmullerLightingExcel(sup.name, "Template");
      return;
    }

    if (
      (matrixData?.availableCountries && matrixData.availableCountries.length > 0) ||
      activeCategory === "Network Cable"
    ) {
      exportMultiCountryExcelFile(sup.name, "Template");
      return;
    }

    const wb = XLSX.utils.book_new();
    const rows = filteredMatrixRows.length > 0 ? filteredMatrixRows : (matrixData?.rows || []);
    const isCableCategory = activeCategory.toLowerCase().includes("cable");
    const supNameLower = sup.name.trim().toLowerCase();
    const matchingSupplierPl = activeCategoryPricelists.find(
      (pl) =>
        (pl.supplierId && pl.supplierId === sup.id) ||
        pl.supplierName.trim().toLowerCase() === supNameLower ||
        supNameLower.includes(pl.supplierName.trim().toLowerCase()) ||
        pl.supplierName.trim().toLowerCase().includes(supNameLower)
    );
    const currentProdWeeks =
      matchingSupplierPl?.productionTimeWeeks !== null && matchingSupplierPl?.productionTimeWeeks !== undefined
        ? matchingSupplierPl.productionTimeWeeks
        : "";

    const headers = [
      "Full Tower Name",
      "Tower Model",
      "Platform",
      "Norm",
      "Category",
      "Quantity",
      "Manufacturing Site / Country",
      "Incoterm (DAP/FCA/EXW)",
      "Production Time (Weeks)",
      "Offered Price EUR",
      ...(isCableCategory ? ["Cu Content Kg"] : []),
      "Comments",
    ];

    const wsData: any[][] = [
      [`Nordex ERP — Official Price List Template: ${activeCategory}`, "", "", "", "", "", "", "", "", "", ""],
      [
        `Supplier: ${sup.name}`,
        `Category: ${activeCategory}`,
        `Year: 2027`,
        `Default Site: ${sup.country || ""}`,
        `Generated: ${new Date().toISOString().split("T")[0]}`,
        "", "", "", "", "", ""
      ],
      headers,
    ];

    if (rows.length > 0) {
      rows.forEach((r) => {
        const q = r.quotes
          ? (r.quotes[sup.name] || Object.values(r.quotes).find((x: any) => x.supplierName === sup.name))
          : null;
        const currentPrice = q ? (Number(q.hollowPrice) || Number(q.landedDap) || "") : "";
        const currentSite = q ? normalizeCountryOrSite(q.manufacturingSite || sup.country || "") : "";
        const currentIncoterm = q?.incoterm || "";

        wsData.push([
          r.fullTowerName || r.towerModel,
          r.towerModel,
          r.platform || "Delta 4000",
          r.norm || "IEC",
          activeCategory,
          "1 Set",
          currentSite,
          currentIncoterm,
          currentProdWeeks,
          currentPrice,
          ...(isCableCategory ? [r.cuContentKg || 0] : []),
          "",
        ]);
      });
    } else {
      const catalogTowers = Array.from(
        new Map(
          (towerBomData || []).map((b) => [
            b.towerModel,
            {
              fullTowerName: b.fullTowerName || `Tower ${b.towerModel}`,
              towerModel: b.towerModel,
              platform: b.platform || "Delta 4000",
              norm: b.norm || "IEC",
            },
          ])
        ).values()
      );

      if (catalogTowers.length > 0) {
        catalogTowers.forEach((tw) => {
          wsData.push([
            tw.fullTowerName,
            tw.towerModel,
            tw.platform,
            tw.norm,
            activeCategory,
            "1 Set",
            "",
            "",
            currentProdWeeks,
            "",
            ...(isCableCategory ? [0] : []),
            "",
          ]);
        });
      } else {
        wsData.push([
          "Tower N155 IECs TC120N TiN 50Hz NCV",
          "TC120N",
          "Delta 4000",
          "IEC",
          activeCategory,
          "1 Set",
          "",
          "",
          currentProdWeeks,
          "",
          ...(isCableCategory ? [0] : []),
          "",
        ]);
      }
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws["!cols"] = [
      { wch: 45 },
      { wch: 20 },
      { wch: 14 },
      { wch: 10 },
      { wch: 25 },
      { wch: 12 },
      { wch: 20 },
      { wch: 24 },
      { wch: 22 },
      { wch: 20 },
      ...(isCableCategory ? [{ wch: 16 }] : []),
      { wch: 30 },
    ];

    const safeSupName = sup.name.replace(/[^a-zA-Z0-9_-]/g, "_");
    XLSX.utils.book_append_sheet(wb, ws, `${safeSupName.slice(0, 25)}`);
    const safeCatName = activeCategory.replace(/[^a-zA-Z0-9_-]/g, "_");
    XLSX.writeFile(wb, `${safeSupName}_${safeCatName}_PriceList_Template.xlsx`);
    toast.success(`Template downloaded with catalog towers for ${sup.name}.`);
  };

  const handleDownloadLogisticsTemplate = () => {
    if (!logisticsImportSelectedSupplierId) {
      toast.warning("Please select a supplier first.");
      return;
    }
    const selectedSup = (dbSuppliers || []).find((s) => s.id === logisticsImportSelectedSupplierId);
    if (!selectedSup) return;

    const isDirectToSite = getInternalsComponentDestination(activeCategory) === "Direct to Site";
    const inherentDestType = isDirectToSite ? "direct_to_site" : "to_tower_manufacturer";

    const supContracts = relevantLogisticsContracts.filter(
      (c) => c.supplierName === selectedSup.name && c.deliveryDestinationType === inherentDestType
    );

    // Identify unique tiers configured for this supplier, sorted by minQuantity
    const supplierTierSpecs: { min: number; max: number | null; label: string; colName: string }[] = [];
    const seenTiers = new Set<string>();

    supContracts.forEach((c) => {
      (c.tiers || []).forEach((t) => {
        const key = `${t.minQuantity}-${t.maxQuantity ?? "plus"}`;
        if (!seenTiers.has(key)) {
          seenTiers.add(key);
          const label =
            t.maxQuantity !== null && t.maxQuantity !== undefined
              ? `${t.minQuantity}–${t.maxQuantity} Sets`
              : `${t.minQuantity}+ Sets`;
          const colName = `Cost (${label})`;
          supplierTierSpecs.push({
            min: Number(t.minQuantity),
            max: t.maxQuantity !== null && t.maxQuantity !== undefined ? Number(t.maxQuantity) : null,
            label,
            colName,
          });
        }
      });
    });

    supplierTierSpecs.sort((a, b) => a.min - b.min);

    // Fallback if supplier has no existing contracts yet
    if (supplierTierSpecs.length === 0) {
      supplierTierSpecs.push(
        { min: 1, max: 4, label: "1–4 Sets", colName: "Cost (1–4 Sets)" },
        { min: 5, max: 19, label: "5–19 Sets", colName: "Cost (5–19 Sets)" },
        { min: 20, max: null, label: "20+ Sets", colName: "Cost (20+ Sets)" }
      );
    }

    const templateRows: any[] = [];

    if (supContracts.length > 0) {
      for (const c of supContracts) {
        const row: Record<string, any> = {
          "Destination Country *": normalizeDestinationName(c.destinationCountry || c.destinationName),
          "Incoterm": c.incoterm || "DAP",
          "Currency *": (c.currency || "EUR").toUpperCase(),
          "Exchange Rate (FX to EUR)": c.exchangeRate ?? 1.0,
          "Transit Time (Weeks)": c.transitTimeWeeks ?? "",
        };

        supplierTierSpecs.forEach((spec, idx) => {
          const matchingTier =
            c.tiers?.find(
              (t) =>
                t.minQuantity === spec.min &&
                (spec.max === null ? t.maxQuantity === null : t.maxQuantity === spec.max)
            ) || c.tiers?.[idx];

          const headerName = idx === 0 ? `${spec.colName} *` : spec.colName;
          row[headerName] = matchingTier?.costPerSet ?? "";
        });

        templateRows.push(row);
      }
    } else {
      const defaultDestinations = [
        "Germany & Denmark",
        "Spain & Portugal",
        "Turkey",
        "China",
        "Asia-Pacific",
        "United States",
        "Canada",
      ];

      for (const d of defaultDestinations) {
        const row: Record<string, any> = {
          "Destination Country *": d,
          "Incoterm": "DAP",
          "Currency *": "EUR",
          "Exchange Rate (FX to EUR)": 1.0,
          "Transit Time (Weeks)": "",
        };

        supplierTierSpecs.forEach((spec, idx) => {
          const headerName = idx === 0 ? `${spec.colName} *` : spec.colName;
          row[headerName] = "";
        });

        templateRows.push(row);
      }
    }

    const ws = XLSX.utils.json_to_sheet(templateRows);
    const colWidths = [
      { wch: 28 }, // Destination Country
      { wch: 12 }, // Incoterm
      { wch: 14 }, // Currency
      { wch: 24 }, // Exchange Rate
      { wch: 22 }, // Transit Time (Weeks)
    ];
    supplierTierSpecs.forEach(() => {
      colWidths.push({ wch: 20 });
    });
    ws["!cols"] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Logistics Agreements");
    const safeSupName = selectedSup.name.replace(/[^a-zA-Z0-9_-]/g, "_");
    XLSX.writeFile(wb, `Logistics_Agreements_Template_${safeSupName}.xlsx`);
    toast.success(`Template downloaded with ${supplierTierSpecs.length} volume tiers for ${selectedSup.name}.`);
  };

  const handleLogisticsExcelFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!logisticsImportSelectedSupplierId) {
      toast.warning("Please select a supplier first before uploading the Excel file.");
      if (logisticsFileInputRef.current) logisticsFileInputRef.current.value = "";
      return;
    }

    setLogisticsImportFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });

        const selectedSup = (dbSuppliers || []).find((s) => s.id === logisticsImportSelectedSupplierId);
        const otherSups = (dbSuppliers || []).filter((s) => s.id !== logisticsImportSelectedSupplierId);

        // Multi-level mismatch check
        const textParts: string[] = [file.name.toLowerCase(), ...wb.SheetNames.map((s) => s.toLowerCase())];
        for (const sName of wb.SheetNames.slice(0, 5)) {
          const wsSample = wb.Sheets[sName];
          if (!wsSample) continue;
          const sampleRows: any[][] = XLSX.utils.sheet_to_json(wsSample, { header: 1 });
          for (let r = 0; r < Math.min(sampleRows.length, 15); r++) {
            if (sampleRows[r]) {
              textParts.push(JSON.stringify(sampleRows[r]).toLowerCase());
            }
          }
        }
        const fullSearchText = textParts.join(" ");

        const checkSupplierMention = (name: string): boolean => {
          const clean = name.toLowerCase().trim();
          if (!clean || clean.length < 3) return false;
          if (fullSearchText.includes(clean)) return true;
          const tokens = clean
            .split(/\s+/)
            .filter((t) => !["cable", "cables", "group", "co", "ltd", "gmbh", "sa", "sl", "ag", "se"].includes(t));
          if (tokens.length >= 2 && tokens.every((t) => fullSearchText.includes(t))) return true;
          if (tokens.length === 1 && tokens[0].length >= 5 && fullSearchText.includes(tokens[0])) return true;
          return false;
        };

        const conflictingSupplier = otherSups.find((s) => checkSupplierMention(s.name));
        const selectedMatches = selectedSup ? checkSupplierMention(selectedSup.name) : false;

        if (conflictingSupplier && !selectedMatches) {
          setLogisticsSupplierValidationStatus({
            status: "mismatch",
            message: `Mismatch detected: This file references supplier "${conflictingSupplier.name}", but you selected "${selectedSup?.name}". Upload is blocked to prevent data corruption.`,
            conflictingSupplier: conflictingSupplier.name,
          });
          setLogisticsImportPreviewAgreements([]);
          setLogisticsDiffSummary(null);
          setIsLogisticsDiffConfirmed(false);
          toast.error(`Supplier mismatch! File belongs to "${conflictingSupplier.name}", not "${selectedSup?.name}".`);
          if (logisticsFileInputRef.current) logisticsFileInputRef.current.value = "";
          return;
        }

        if (conflictingSupplier && selectedMatches) {
          setLogisticsSupplierValidationStatus({
            status: "valid",
            message: `Verified: File matches "${selectedSup?.name}". (Note: Document also references "${conflictingSupplier.name}")`,
          });
        } else {
          setLogisticsSupplierValidationStatus({
            status: "valid",
            message: `Verified: Document ready for "${selectedSup?.name}".`,
          });
        }

        const sheetName = wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

        let headerRowIdx = 0;
        for (let r = 0; r < Math.min(rows.length, 10); r++) {
          const rowStr = JSON.stringify(rows[r] || []).toLowerCase();
          if (rowStr.includes("destination") || rowStr.includes("logistics") || rowStr.includes("provider") || rowStr.includes("tier")) {
            headerRowIdx = r;
            break;
          }
        }

        const rawHeaders = (rows[headerRowIdx] || []).map((h: any) => String(h || "").trim());
        const lowerHeaders = rawHeaders.map((h) => h.toLowerCase());

        const destCountryIdx = lowerHeaders.findIndex((h) => h.includes("country") || h.includes("pais") || h.includes("destination") || h.includes("destino"));
        const destNameIdx = lowerHeaders.findIndex((h) => h.includes("destination name") || h.includes("nombre destino"));
        const incotermIdx = lowerHeaders.findIndex((h) => h.includes("incoterm"));
        const currencyIdx = lowerHeaders.findIndex((h) => h.includes("currency") || h.includes("moneda") || h.includes("divisa"));
        const fxIdx = lowerHeaders.findIndex((h) => h.includes("exchange") || h.includes("fx") || h.includes("tipo de cambio") || (h.includes("rate") && !h.includes("transit") && !h.includes("best")));
        const transitIdx = lowerHeaders.findIndex((h) => h.includes("transit") || h.includes("lead time") || h.includes("leadtime"));

        // Dynamically detect all tier columns in file
        interface DetectedTierCol {
          colIdx: number;
          header: string;
          minQuantity: number;
          maxQuantity: number | null;
        }

        const detectedTierCols: DetectedTierCol[] = [];

        rawHeaders.forEach((h, colIdx) => {
          if (colIdx === destCountryIdx || colIdx === destNameIdx || colIdx === incotermIdx || colIdx === currencyIdx || colIdx === fxIdx || colIdx === transitIdx) {
            return;
          }

          const hClean = h.toLowerCase();
          // Match range e.g. "1-2", "1–2", "3-4", "5-9", "5–19", "6-15", "1-4"
          const rangeMatch = hClean.match(/(\d+)\s*[-–]\s*(\d+)/);
          if (rangeMatch) {
            detectedTierCols.push({
              colIdx,
              header: h,
              minQuantity: parseInt(rangeMatch[1], 10),
              maxQuantity: parseInt(rangeMatch[2], 10),
            });
            return;
          }

          // Match plus e.g. "10+", "16+", "20+"
          const plusMatch = hClean.match(/(\d+)\s*\+/);
          if (plusMatch) {
            detectedTierCols.push({
              colIdx,
              header: h,
              minQuantity: parseInt(plusMatch[1], 10),
              maxQuantity: null,
            });
            return;
          }

          // Match "tier 1", "tier 2", "tier 3" if no numbers found
          if (hClean.includes("tier 1") || hClean.includes("base")) {
            detectedTierCols.push({ colIdx, header: h, minQuantity: 1, maxQuantity: 4 });
          } else if (hClean.includes("tier 2")) {
            detectedTierCols.push({ colIdx, header: h, minQuantity: 5, maxQuantity: 19 });
          } else if (hClean.includes("tier 3")) {
            detectedTierCols.push({ colIdx, header: h, minQuantity: 20, maxQuantity: null });
          }
        });

        detectedTierCols.sort((a, b) => a.minQuantity - b.minQuantity);

        // Fallback if no tier columns detected
        if (detectedTierCols.length === 0) {
          rawHeaders.forEach((h, colIdx) => {
            if (colIdx !== destCountryIdx && colIdx !== destNameIdx && colIdx !== incotermIdx && colIdx !== currencyIdx && colIdx !== fxIdx && colIdx !== transitIdx) {
              detectedTierCols.push({ colIdx, header: h, minQuantity: 1, maxQuantity: null });
            }
          });
        }

        const isDirectToSite = getInternalsComponentDestination(activeCategory) === "Direct to Site";
        const deliveryDestinationType = isDirectToSite ? "direct_to_site" : "to_tower_manufacturer";
        const provider = selectedSup?.name || "Supplier";
        const originCountry = selectedSup?.country || "Germany";

        const parsedAgreements: any[] = [];

        for (let r = headerRowIdx + 1; r < rows.length; r++) {
          const row = rows[r] || [];
          const rawDest = (destCountryIdx >= 0 && row[destCountryIdx] !== undefined ? row[destCountryIdx] : (destNameIdx >= 0 ? row[destNameIdx] : "")) || "";
          const destNormalized = normalizeDestinationName(String(rawDest).trim());
          if (!destNormalized || destNormalized.toLowerCase().includes("total") || destNormalized.startsWith("#")) continue;

          const incoterm = incotermIdx >= 0 && row[incotermIdx] ? String(row[incotermIdx]).trim() : "DAP";
          const rowCurrency = currencyIdx >= 0 && row[currencyIdx] ? String(row[currencyIdx]).trim().toUpperCase() : "EUR";
          const rowFx = fxIdx >= 0 && row[fxIdx] !== undefined && row[fxIdx] !== null && String(row[fxIdx]).trim() !== "" ? Number(row[fxIdx]) || 1.0 : 1.0;
          const rawTransit = transitIdx >= 0 ? row[transitIdx] : undefined;
          const parsedTransit =
            rawTransit !== undefined && rawTransit !== null && String(rawTransit).trim() !== ""
              ? Math.max(0, Math.min(52, Math.round(Number(String(rawTransit).replace(/[^0-9.]/g, "")))))
              : null;
          const rowTransitWeeks = parsedTransit !== null && !Number.isNaN(parsedTransit) ? parsedTransit : null;

          const parsedTiers = detectedTierCols.map((tc) => {
            const rawVal = row[tc.colIdx];
            const cost = rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== "" ? Number(rawVal) : 0;
            return {
              minQuantity: tc.minQuantity,
              maxQuantity: tc.maxQuantity,
              costPerSet: Number(cost.toFixed(2)),
              currency: rowCurrency,
            };
          });

          parsedAgreements.push({
            logisticsProvider: provider,
            deliveryDestinationType,
            destinationName: destNormalized,
            incoterm,
            originCountry,
            destinationCountry: destNormalized,
            transitTimeWeeks: rowTransitWeeks,
            currency: rowCurrency,
            exchangeRate: rowFx,
            status: "active",
            tiers: parsedTiers,
          });
        }

        setLogisticsImportPreviewAgreements(parsedAgreements);
        setIsLogisticsDiffConfirmed(false);
        previewLogisticsDiffMutation.mutate({
          supplierId: selectedSup?.id,
          supplierName: selectedSup?.name || "Supplier",
          category: activeCategory,
          agreements: parsedAgreements,
        });
        toast.info(`Logistics Excel parsed: ${parsedAgreements.length} destination agreements processed.`);
      } catch (err: any) {
        toast.error("Error processing Logistics Excel: " + err.message);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleConfirmLogisticsImport = () => {
    if (!logisticsImportSelectedSupplierId) {
      toast.error("Please select a supplier first.");
      return;
    }
    if (logisticsSupplierValidationStatus.status === "mismatch") {
      toast.error("Cannot import file: Supplier mismatch detected.");
      return;
    }
    if (logisticsImportPreviewAgreements.length === 0) {
      toast.error("No valid logistics agreements to import.");
      return;
    }
    if (!isLogisticsDiffConfirmed) {
      toast.warning("Please review the rate modifications and check the confirmation box to proceed.");
      return;
    }
    const selectedSup = (dbSuppliers || []).find((s) => s.id === logisticsImportSelectedSupplierId);
    importLogisticsAgreementsMutation.mutate({
      supplierId: logisticsImportSelectedSupplierId,
      supplierName: selectedSup?.name || "Supplier",
      category: activeCategory,
      agreements: logisticsImportPreviewAgreements,
    });
  };

  const handleDownloadTabularTemplate = () => {
    const wb = XLSX.utils.book_new();
    const catalogTowers = Array.from(
      new Map(
        (towerBomData || []).map((b) => [
          b.towerModel,
          {
            fullTowerName: b.fullTowerName || `Tower ${b.towerModel}`,
            towerModel: b.towerModel,
            platform: b.platform || "Delta 4000",
            norm: b.norm || "IEC",
          },
        ])
      ).values()
    );

    const wsData: any[][] = [
      [
        "Full Tower Name",
        "Tower Model",
        "Platform",
        "Norm",
        "Category",
        "Quantity",
        "Manufacturing Site / Country",
        "Incoterm (DAP/FCA/EXW)",
        "Offered Price EUR",
        "Comments",
      ],
    ];

    if (catalogTowers.length > 0) {
      catalogTowers.forEach((tw) => {
        wsData.push([
          tw.fullTowerName,
          tw.towerModel,
          tw.platform,
          tw.norm,
          activeCategory,
          "1 Set",
          "EU",
          "DAP",
          "",
          "",
        ]);
      });
    } else {
      wsData.push([
        "Tower N155 IECs TC120N TiN 50Hz NCV",
        "TC120N",
        "Delta 4000",
        "IEC",
        activeCategory,
        "1 Set",
        "EU",
        "DAP",
        "",
        "",
      ]);
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws["!cols"] = [
      { wch: 45 },
      { wch: 20 },
      { wch: 14 },
      { wch: 10 },
      { wch: 25 },
      { wch: 12 },
      { wch: 20 },
      { wch: 24 },
      { wch: 20 },
      { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, "Pricelist_Template");
    XLSX.writeFile(wb, "Nordex_Price_List_Template_Tabular.xlsx");
    toast.success("Tabular template downloaded with catalog towers.");
  };

  const handleDownloadMatrixTemplate = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      ["Price List 2026 - Modular Kits / Cable Clamps", "", "", "", "", "", ""],
      ["Windchill Status", "Valid until: 31.12.2026", "Unit Price EUR DAP Germany:", 4.85, 7.20, 1.45, 9.60],
      ["Windchill ID", "Nordex BOM Doc", "Tower Model", "Clamp K 26/38", "Clamp K 50/75", "Rubber-inlay 50/75", "Clamp K 75/100"],
      ["SAP Material", "", "SAP Number", "8012615", "8021810", "8034501", "8021811"],
      ["W-001201", "NX-DOC-08451", "TS105", 48, 24, 24, 0],
      ["W-001202", "NX-DOC-08452", "TS105-01", 48, 24, 24, 0],
      ["W-001203", "NX-DOC-08453", "TS105-04", 48, 24, 24, 0],
      ["W-001204", "NX-DOC-08454", "TS125-01", 60, 30, 30, 6],
      ["W-001205", "NX-DOC-08455", "TS140-01", 72, 36, 36, 12]
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, "Clamps_Matrix");
    XLSX.writeFile(wb, "Nordex_Price_List_Template_Clamps_Matrix.xlsx");
    toast.success("Matrix template downloaded successfully.");
  };

  // Generate Official RFQ Template for Suppliers using Nordex Catalog Towers
  const handleDownloadOfficialRfqTemplate = () => {
    const wb = XLSX.utils.book_new();

    if (activeCategory === "Cable Clamps") {
      // 1. Clamps Matrix with catalog tower models
      const distinctTowers = Array.from(
        new Set([
          ...(towerBomData || []).map((b) => b.towerModel),
          ...(matrixData?.rows || []).map((r) => r.towerModel),
          "TS105",
          "TS105-01",
          "TS105-04",
          "TS125-01",
          "TS140-01",
          "TS149-01",
          "TS164-00",
        ])
      ).filter(Boolean);

      const wsData: any[][] = [
        ["NORDEX SE - OFFICIAL RFQ TEMPLATE: CABLE CLAMPS & MODULAR HARDWARE 2026/2027", "", "", "", "", "", ""],
        ["Supplier Name:", "[ FILL SUPPLIER NAME ]", "Offered Incoterm:", "[ EXW / FCA / DAP ]", "Offer Validity:", "[ 31.12.2027 ]", ""],
        ["Windchill Status", "Valid until: 31.12.2027", "UNIT PRICE (EUR) [TO FILL]:", "", "", "", ""],
        ["Windchill ID", "Nordex BOM Doc", "Tower Model", "Clamp K 26/38", "Clamp K 50/75", "Rubber-inlay 50/75", "Clamp K 75/100"],
        ["SAP Material", "", "SAP Number", "8012615", "8021810", "8034501", "8021811"],
      ];

      distinctTowers.forEach((tower, idx) => {
        const existingRow = matrixData?.rows?.find((r) => r.towerModel === tower);
        const subK26 = existingRow?.subItems?.find((s) => s.componentName.includes("26/38"))?.quantity || (tower.includes("140") || tower.includes("164") ? 72 : tower.includes("125") ? 60 : 48);
        const subK50 = existingRow?.subItems?.find((s) => s.componentName.includes("50/75"))?.quantity || (tower.includes("140") || tower.includes("164") ? 36 : tower.includes("125") ? 30 : 24);
        const subRubber = subK50;
        const subK75 = tower.includes("140") || tower.includes("164") ? 12 : tower.includes("125") ? 6 : 0;

        wsData.push([
          `W-00${1200 + idx}`,
          `NX-DOC-0845${(idx % 9) + 1}`,
          tower,
          subK26,
          subK50,
          subRubber,
          subK75,
        ]);
      });

      const ws = XLSX.utils.aoa_to_sheet(wsData);
      XLSX.utils.book_append_sheet(wb, ws, "Clamps_RFQ_Matrix");
      XLSX.writeFile(wb, `Nordex_Official_RFQ_Cable_Clamps_Catalog_Towers.xlsx`);
      toast.success("Official Cable Clamps RFQ template generated with catalog towers.");
    } else {
      // 2. Tabular RFQ with catalog tower models and components
      const relevantBom = (towerBomData || []).filter(
        (b) => b.category === activeCategory || (activeCategory === "LV-Cables" && b.category.includes("Cable"))
      );

      const itemsToExport = relevantBom.length > 0 ? relevantBom : (matrixData?.rows || []);

      const isCable = activeCategory.toLowerCase().includes("cable");
      const rfqRows: any[] = itemsToExport.map((item: any) => ({
        "Full Tower Name": item.fullTowerName || (item.towerModel ? `Tower ${item.towerModel}` : ""),
        "Tower Model": item.towerModel,
        "Platform": item.platform || "Delta 4000",
        "Norm": item.norm || "IEC",
        "Category": activeCategory,
        "Quantity": "1 Set",
        "Manufacturing Site [SUPPLIER]": "",
        "Incoterm (DAP / FCA / EXW) [SUPPLIER]": "",
        "Offered Price EUR [SUPPLIER]": "",
        ...(isCable ? { "Cu Content Kg": item.cuContentKg || 0 } : {}),
        "Comments / Notes [SUPPLIER]": "",
      }));

      if (rfqRows.length === 0) {
        const catalogTowers = Array.from(
          new Map(
            (towerBomData || []).map((b) => [
              b.towerModel,
              {
                fullTowerName: b.fullTowerName || `Tower ${b.towerModel}`,
                towerModel: b.towerModel,
                platform: b.platform || "Delta 4000",
                norm: b.norm || "IEC",
              },
            ])
          ).values()
        );
        catalogTowers.forEach((tw) => {
          rfqRows.push({
            "Full Tower Name": tw.fullTowerName,
            "Tower Model": tw.towerModel,
            "Platform": tw.platform,
            "Norm": tw.norm,
            "Category": activeCategory,
            "Quantity": "1 Set",
            "Manufacturing Site [SUPPLIER]": "",
            "Incoterm (DAP / FCA / EXW) [SUPPLIER]": "",
            "Offered Price EUR [SUPPLIER]": "",
            ...(isCable ? { "Cu Content Kg": 0 } : {}),
            "Comments / Notes [SUPPLIER]": "",
          });
        });
      }

      const ws = XLSX.utils.json_to_sheet(rfqRows);
      XLSX.utils.book_append_sheet(wb, ws, "RFQ_Template");
      XLSX.writeFile(wb, `Nordex_Official_RFQ_${activeCategory.replace(/\s+/g, "_")}_Catalog_Towers.xlsx`);
      toast.success(`Official RFQ template for ${activeCategory} generated with catalog towers.`);
    }
  };

  // Export Comparison Matrix to Excel
  const handleExportMatrixToExcel = () => {
    if (!matrixData?.rows || matrixData.rows.length === 0) {
      toast.error("No matrix data to export.");
      return;
    }

    if (activeCategory === "Tower Door") {
      const primarySupplier = matrixData.suppliers?.[0]?.name || "Tower_Door";
      const primaryInc = matrixData.suppliers?.[0]?.incoterm || "EXW";
      exportTowerDoorExcelFile(primarySupplier, primaryInc, "PriceList");
      return;
    }

    if (activeCategory === "Service Lift") {
      const wb = XLSX.utils.book_new();
      const normLabel =
        (SERVICE_LIFT_NORMS || []).find((n) => n.key === serviceLiftNorm)?.label || "EN 81-44";
      const addonLabels =
        serviceLiftAddons.length > 0
          ? SERVICE_LIFT_ADDONS.filter((a) => serviceLiftAddons.includes(a.key))
              .map((a) => a.label)
              .join(" + ")
          : "None (Base Lift Only)";

      const summaryRows = matrixData.rows.map((r) => {
        const rowObj: Record<string, string | number | null> = {
          "Full Tower": r.fullTowerName || r.towerModel,
          "Active Lift Norm": normLabel,
          "Selected Add-ons": addonLabels,
        };

        let bestPrice = Infinity;
        let bestSup = "-";

        matrixData.suppliers.forEach((sup) => {
          const colKey = sup.key || sup.name;
          const q = r.quotes[colKey] || r.quotes[sup.name];
          const lp = q?.liftPrices ?? null;
          const calc = computeServiceLiftConfiguredPrice(lp, serviceLiftNorm, serviceLiftAddons);
          if (calc.isOffered && calc.totalPrice < bestPrice) {
            bestPrice = calc.totalPrice;
            bestSup = sup.name;
          }
          rowObj[`${sup.name} - Configured Total (EUR)`] = calc.isOffered ? calc.totalPrice : null;
          rowObj[`${sup.name} - Base Standard (EUR)`] = lp?.baseStandard ?? null;
          rowObj[`${sup.name} - Base EN81-44 (EUR)`] = lp?.baseEn8144 ?? null;
          rowObj[`${sup.name} - Base United States (EUR)`] = lp?.countryBases?.["United States"] ?? null;
          rowObj[`${sup.name} - Base Australia (EUR)`] = lp?.countryBases?.["Australia"] ?? null;
          rowObj[`${sup.name} - Base New Zealand (EUR)`] = lp?.countryBases?.["New Zealand"] ?? null;
          rowObj[`${sup.name} - Signaling & Sound (EUR)`] = lp?.signalingAndSound ?? null;
          rowObj[`${sup.name} - Emergency Pull Cord (EUR)`] = lp?.emergencyPullCord ?? null;
          rowObj[`${sup.name} - Call Function (EUR)`] = lp?.callFunction ?? null;
        });

        rowObj["Best Configured Price (EUR)"] = bestPrice < Infinity ? bestPrice : null;
        rowObj["Best Supplier"] = bestSup;
        return rowObj;
      });

      const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
      wsSummary["!cols"] = [
        { wch: 46 },
        { wch: 24 },
        { wch: 34 },
        ...matrixData.suppliers.flatMap(() => [
          { wch: 26 },
          { wch: 22 },
          { wch: 22 },
          { wch: 26 },
          { wch: 24 },
          { wch: 26 },
          { wch: 24 },
          { wch: 26 },
          { wch: 24 },
        ]),
        { wch: 26 },
        { wch: 28 },
      ];
      XLSX.utils.book_append_sheet(wb, wsSummary, "Comparison_Matrix");

      for (const sup of matrixData.suppliers) {
        const supLower = sup.name.trim().toLowerCase();
        const supTemplate = buildServiceLiftSupplierTemplateData({
          supplierName: sup.name,
          incoterm: sup.incoterm || "FCA",
          rows: matrixData.rows.map((r) => {
            const colKey = sup.key || sup.name;
            const q =
              r.quotes[colKey] ||
              r.quotes[sup.name] ||
              Object.values(r.quotes || {}).find((x) => x.supplierName.trim().toLowerCase() === supLower);
            return {
              fullTowerName: r.fullTowerName || r.towerModel,
              incoterm: q?.incoterm || sup.incoterm || "FCA",
              liftPrices: q?.liftPrices ?? null,
            };
          }),
        });
        const wsSup = XLSX.utils.aoa_to_sheet(supTemplate.sheetRows);
        wsSup["!cols"] = supTemplate.columnWidths;
        const supRange = XLSX.utils.decode_range(wsSup["!ref"] || "A1");
        for (let r = 3; r <= supRange.e.r; r++) {
          for (let c = 2; c <= 9; c++) {
            const addr = XLSX.utils.encode_cell({ r, c });
            const cell = wsSup[addr];
            if (cell && typeof cell.v === "number") {
              cell.z = "#,##0.00";
            }
          }
        }
        const safeTab = sup.name.replace(/[\\/?*[\]:]/g, "").trim().slice(0, 31) || "Supplier";
        XLSX.utils.book_append_sheet(wb, wsSup, safeTab);
      }

      XLSX.writeFile(wb, "VEGA_PriceList_Service_Lift_Benchmark.xlsx");
      toast.success("Service Lift benchmark & editable supplier tabs exported to Excel.");
      return;
    }

    if (
      isTowerLightingCategory(activeCategory) &&
      matrixData.rows.some((r) => Object.values(r.quotes || {}).some((q) => Boolean(q.lightingPrices)))
    ) {
      const wb = XLSX.utils.book_new();
      const tierLabel =
        lightingVolumeTier === "lt5"
          ? "1-4 sets"
          : lightingVolumeTier === "gte10"
            ? ">= 10 sets"
            : "5-9 sets";
      const activeDestLabel =
        lightingDestinationKey === NANHUA_EXW_DESTINATION_KEY
          ? "EXW (Base Material)"
          : NANHUA_LIGHTING_DESTINATIONS.find((d) => d.key === lightingDestinationKey)?.label ||
            lightingDestinationKey;

      const summarySupplierMeta = (() => {
        const nameCounts = new Map<string, number>();
        for (const sup of matrixData.suppliers) {
          const n = sup.name.trim();
          nameCounts.set(n, (nameCounts.get(n) || 0) + 1);
        }
        const seenIdx = new Map<string, number>();
        return matrixData.suppliers.map((sup) => {
          const colKey = sup.key || sup.name;
          const baseName = sup.name.trim();
          const count = nameCounts.get(baseName) || 1;
          const idx = (seenIdx.get(baseName) || 0) + 1;
          seenIdx.set(baseName, idx);
          const displayName = count > 1 ? `${baseName} #${idx}` : baseName;
          const usesStructuredLighting = matrixData.rows.some((r) => {
            const q = r.quotes[colKey] || r.quotes[sup.name];
            return Boolean(q?.lightingPrices);
          });
          const hasAnyLeadTime = matrixData.rows.some((r) => {
            const q = r.quotes[colKey] || r.quotes[sup.name];
            if (!q?.lightingPrices) return false;
            return (
              Object.values(q.lightingPrices.tiers?.lt5 || {}).some((e) => e.leadTimeDays !== null) ||
              Object.values(q.lightingPrices.tiers?.gte5 || {}).some((e) => e.leadTimeDays !== null)
            );
          });
          return { sup, colKey, displayName, usesStructuredLighting, hasAnyLeadTime };
        });
      })();

      const summaryHeaders: string[] = [
        "Full Tower (Master Schedule)",
        "Tower Code",
        "Volume Tier",
        "Delivery Route",
      ];
      for (const sm of summarySupplierMeta) {
        if (sm.usesStructuredLighting) {
          summaryHeaders.push(`${sm.displayName} (${tierLabel}) EUR`);
          summaryHeaders.push(`${sm.displayName} Incoterm`);
          if (sm.hasAnyLeadTime) {
            summaryHeaders.push(`${sm.displayName} Lead Time (days)`);
          }
        } else {
          summaryHeaders.push(`${sm.displayName} EUR`);
        }
      }
      summaryHeaders.push("Best Offer (EUR)", "Best Supplier");

      const summaryRows = matrixData.rows.map((r) => {
        const rowObj: Record<string, string | number | null> = {
          "Full Tower (Master Schedule)": r.fullTowerName || r.towerModel,
          "Tower Code": r.towerModel,
          "Volume Tier": tierLabel,
          "Delivery Route": activeDestLabel,
        };
        let bestPrice = Infinity;
        let bestSup = "-";

        for (const sm of summarySupplierMeta) {
          const q = r.quotes[sm.colKey] || r.quotes[sm.sup.name];
          if (sm.usesStructuredLighting) {
            if (q?.lightingPrices) {
              const calc = computeTowerLightingConfiguredPrice(q.lightingPrices, {
                volumeTier: lightingVolumeTier,
                destinationKey: lightingDestinationKey,
              });
              const price = calc.available && calc.priceEur !== null ? calc.priceEur : null;
              rowObj[`${sm.displayName} (${tierLabel}) EUR`] = price;
              rowObj[`${sm.displayName} Incoterm`] = price !== null ? calc.incoterm || "-" : "-";
              if (sm.hasAnyLeadTime) {
                rowObj[`${sm.displayName} Lead Time (days)`] = price !== null ? calc.leadTimeDays ?? null : null;
              }
              if (price !== null && price > 0 && price < bestPrice) {
                bestPrice = price;
                bestSup = sm.displayName;
              }
            } else {
              rowObj[`${sm.displayName} (${tierLabel}) EUR`] = null;
              rowObj[`${sm.displayName} Incoterm`] = null;
              if (sm.hasAnyLeadTime) {
                rowObj[`${sm.displayName} Lead Time (days)`] = null;
              }
            }
          } else {
            const price = q && q.landedDap > 0 ? q.landedDap : null;
            rowObj[`${sm.displayName} EUR`] = price;
            if (price !== null && price < bestPrice) {
              bestPrice = price;
              bestSup = sm.displayName;
            }
          }
        }

        rowObj["Best Offer (EUR)"] = bestPrice < Infinity ? Number(bestPrice.toFixed(2)) : null;
        rowObj["Best Supplier"] = bestSup;
        return rowObj;
      });

      const wsSummary = XLSX.utils.json_to_sheet(summaryRows, { header: summaryHeaders });
      wsSummary["!cols"] = summaryHeaders.map((h, i) =>
        i === 0 ? { wch: 46 } : i === 3 ? { wch: 30 } : { wch: Math.max(16, h.length + 3) }
      );
      XLSX.utils.book_append_sheet(wb, wsSummary, "Comparison_Matrix");

      const nanhuaRowsForExport = matrixData.rows
        .filter((r) =>
          Object.values(r.quotes || {}).some(
            (q) => isNanhuaSupplier(q.supplierName) && Boolean(q.lightingPrices)
          )
        )
        .map((r) => {
          const nq = Object.values(r.quotes || {}).find(
            (q) => isNanhuaSupplier(q.supplierName) && Boolean(q.lightingPrices)
          );
          return {
            towerModel: r.fullTowerName || r.towerModel,
            lightingPrices: nq?.lightingPrices ?? null,
          };
        });

      if (nanhuaRowsForExport.length > 0) {
        const sheets = buildNanhuaLightingWorkbookSheets({
          supplierName: "Nanhua",
          rows: nanhuaRowsForExport,
        });
        for (const s of sheets) {
          const ws = XLSX.utils.aoa_to_sheet(s.rows);
          ws["!cols"] = [
            { wch: 46 },
            { wch: 14 },
            ...NANHUA_LIGHTING_DESTINATIONS.map(() => ({ wch: 24 })),
          ];
          XLSX.utils.book_append_sheet(wb, ws, s.sheetName);
        }
      }

      const wielandRowsForExport = matrixData.rows
        .filter((r) =>
          Object.values(r.quotes || {}).some(
            (q) => isWielandSupplier(q.supplierName) && Boolean(q.lightingPrices)
          )
        )
        .map((r) => {
          const wq = Object.values(r.quotes || {}).find(
            (q) => isWielandSupplier(q.supplierName) && Boolean(q.lightingPrices)
          );
          return {
            towerModel: r.fullTowerName || r.towerModel,
            lightingPrices: wq?.lightingPrices ?? null,
          };
        });

      if (wielandRowsForExport.length > 0) {
        const wSheet = buildWielandLightingWorkbookSheet({
          supplierName: "Wieland",
          rows: wielandRowsForExport,
        });
        const wsW = XLSX.utils.aoa_to_sheet(wSheet.rows);
        wsW["!cols"] = [
          { wch: 46 },
          { wch: 14 },
          { wch: 20 },
          { wch: 20 },
          { wch: 24 },
          { wch: 24 },
          { wch: 24 },
          { wch: 26 },
          { wch: 26 },
          { wch: 26 },
        ];
        XLSX.utils.book_append_sheet(wb, wsW, wSheet.sheetName);
      }

      const weidmullerRowsForExport = matrixData.rows
        .filter((r) =>
          Object.values(r.quotes || {}).some(
            (q) => isWeidmullerSupplier(q.supplierName) && Boolean(q.lightingPrices)
          )
        )
        .map((r) => {
          const wmq = Object.values(r.quotes || {}).find(
            (q) => isWeidmullerSupplier(q.supplierName) && Boolean(q.lightingPrices)
          );
          return {
            towerModel: r.fullTowerName || r.towerModel,
            lightingPrices: wmq?.lightingPrices ?? null,
          };
        });

      if (weidmullerRowsForExport.length > 0) {
        const wmSheet = buildWeidmullerLightingWorkbookSheet({
          supplierName: "Weidmüller",
          rows: weidmullerRowsForExport,
        });
        const wsWm = XLSX.utils.aoa_to_sheet(wmSheet.rows);
        wsWm["!cols"] = [{ wch: 46 }, { wch: 22 }, { wch: 26 }, { wch: 22 }];
        XLSX.utils.book_append_sheet(wb, wsWm, wmSheet.sheetName);
      }

      XLSX.writeFile(wb, "VEGA_PriceList_Tower_Lighting_Benchmark.xlsx");
      toast.success("Tower Lighting benchmark & editable Nanhua / Wieland / Weidmüller sheets exported to Excel.");
      return;
    }

    if (matrixData.availableCountries && matrixData.availableCountries.length > 0) {
      const primarySupplier = matrixData.suppliers?.[0]?.name || activeCategory;
      exportMultiCountryExcelFile(primarySupplier, "PriceList");
      return;
    }

    const exportRows = matrixData.rows.map((r) => {
      const rowObj: Record<string, any> = {
        "Tower Model": r.fullTowerName || r.towerModel,
        "Tower Code": r.towerModel,
        "Component": r.componentName,
        "SAP Code": r.sapCode,
        "NX-Doc": r.nxDoc,
        "Norm": r.norm,
        "Copper (kg)": r.cuContentKg,
        "Best Landed Price": r.lowestLandedPrice,
        "Best Supplier": r.lowestSupplier,
      };

      matrixData.suppliers.forEach((sup) => {
        const q = r.quotes[sup.name];
        if (q) {
          rowObj[`${sup.name} - Landed DAP (€)`] = q.landedDap;
          rowObj[`${sup.name} - Hollow Base (€)`] = q.hollowPrice;
          rowObj[`${sup.name} - Copper (€)`] = q.cuPrice;
          rowObj[`${sup.name} - vs Top (%)`] = q.deltaPercent ? `+${q.deltaPercent}%` : "0%";
          rowObj[`${sup.name} - YoY vs 2026 (%)`] = q.deltaYoYPercent ? `${q.deltaYoYPercent > 0 ? "+" : ""}${q.deltaYoYPercent}%` : "-";
        } else {
          rowObj[`${sup.name} - Landed DAP (€)`] = "-";
        }
      });

      return rowObj;
    });

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Matrix_Benchmark");
    XLSX.writeFile(wb, `VEGA_PriceList_Benchmark_${activeCategory}_${destRegion.replace("/", "_")}.xlsx`);
    toast.success("Excel file exported successfully.");
  };

  // Filtered rows for matrix view
  const filteredMatrixRows = useMemo(() => {
    if (!matrixData?.rows) return [];
    if (!searchTerm.trim()) return matrixData.rows;
    const term = searchTerm.toLowerCase();
    return matrixData.rows.filter(
      (r) =>
        r.towerModel.toLowerCase().includes(term) ||
        (r.fullTowerName && r.fullTowerName.toLowerCase().includes(term)) ||
        (r.fetType && r.fetType.toLowerCase().includes(term)) ||
        (r.mappedTowers && r.mappedTowers.some((tw) => tw.toLowerCase().includes(term))) ||
        r.componentName.toLowerCase().includes(term) ||
        r.sapCode.toLowerCase().includes(term) ||
        r.nxDoc.toLowerCase().includes(term)
    );
  }, [matrixData?.rows, searchTerm]);

  // Overall best supplier summary for current destination
  const bestSupplierOverall = useMemo(() => {
    if (!matrixData?.suppliers || matrixData.suppliers.length === 0 || filteredMatrixRows.length === 0) return null;
    const supplierWins: Record<string, number> = {};
    filteredMatrixRows.forEach((row) => {
      matrixData.suppliers.forEach((sup) => {
        const q = row.quotes[sup.name];
        if (q?.isLowest) {
          supplierWins[sup.name] = (supplierWins[sup.name] || 0) + 1;
        }
      });
    });
    const best = Object.entries(supplierWins).sort((a, b) => b[1] - a[1])[0];
    if (!best) return { name: matrixData.suppliers[0]?.name || "", wins: 0, total: filteredMatrixRows.length };
    return { name: best[0], wins: best[1], total: filteredMatrixRows.length };
  }, [matrixData?.suppliers, filteredMatrixRows]);

  // Active Category Helpers & Coverage Metrics
  const isCopperCategory = useMemo(() => {
    return activeCategory === "LV-Cables" || activeCategory === "MV-Cables" || activeCategory === "Busbars";
  }, [activeCategory]);

  const activeCategoryPricelists = useMemo(() => {
    const aliases = getCategoryAliases(activeCategory);
    return (pricelistsData?.pricelists || []).filter(
      (pl) => pl.category === activeCategory || aliases.includes(pl.category)
    );
  }, [pricelistsData?.pricelists, activeCategory]);

  const supplierCoverage = useMemo(() => {
    const aliases = getCategoryAliases(activeCategory);

    const normalizeSupplierName = (name: string): string => {
      const trimmed = name.trim();
      const lower = trimmed.toLowerCase();
      if (lower.includes("far east")) return "Far East Cable";
      if (lower.includes("prysmian")) return "Prysmian";
      if (lower.includes("lynxeo")) return "Lynxeo";
      if (lower.includes("baosheng")) return "Baosheng";
      if (lower.includes("hengtong")) return "Hengtong";
      if (lower.includes("cameron")) return "Cameron Wire";
      if (lower.includes("zerbst")) return "Zerbst";
      if (lower.includes("hiten")) return "Hiten / SC";
      if (lower.includes("avanti")) return "Avanti Wind Systems";
      if (lower.includes("schneider") || lower.includes("rittal")) return "Schneider Electric / Rittal";
      return trimmed;
    };

    // 1. All pricelists for activeCategory (matching category or any alias)
    const categoryPls = (pricelistsData?.pricelists || []).filter(
      (pl) => pl.category === activeCategory || aliases.includes(pl.category)
    );

    // Group pricelists by normalized supplier name
    const plsBySupplier = new Map<string, typeof categoryPls>();
    categoryPls.forEach((pl) => {
      const normName = normalizeSupplierName(pl.supplierName);
      if (!plsBySupplier.has(normName)) {
        plsBySupplier.set(normName, []);
      }
      plsBySupplier.get(normName)!.push(pl);
    });

    // 2. All suppliers from dbSuppliers registered for this category
    const registeredSuppliers = (dbSuppliers || []).filter(
      (s) => s.categories && aliases.some((a) => s.categories?.includes(a))
    );

    // 3. Union of all suppliers: registered in dbSuppliers + any with a pricelist in categoryPls
    const allSuppliersMap = new Map<string, { id?: string; name: string; country?: string | null; status?: string }>();

    registeredSuppliers.forEach((s) => {
      const normName = normalizeSupplierName(s.name);
      if (!allSuppliersMap.has(normName)) {
        allSuppliersMap.set(normName, {
          id: s.id,
          name: normName,
          country: s.country,
          status: s.status,
        });
      }
    });

    categoryPls.forEach((pl) => {
      const normName = normalizeSupplierName(pl.supplierName);
      if (!allSuppliersMap.has(normName)) {
        allSuppliersMap.set(normName, {
          name: normName,
          country: pl.supplierCountry,
          status: "active",
        });
      }
    });

    // 4. Split into withPriceList and withoutPriceList
    const withPriceList: string[] = [];
    const withoutPriceList: string[] = [];

    allSuppliersMap.forEach((sup, normName) => {
      const pls = plsBySupplier.get(normName);
      if (pls && pls.length > 0) {
        withPriceList.push(normName);
      } else {
        withoutPriceList.push(normName);
      }
    });

    // 5. Real Share of Wallet (SOW) from awarded pricelists
    const sowBreakdown: Array<{ name: string; percentage: number }> = [];
    allSuppliersMap.forEach((sup, normName) => {
      const pls = plsBySupplier.get(normName);
      if (pls && pls.length > 0) {
        const awardedPl = pls.find((p) => p.isAwarded && (p.awardedSow || 0) > 0);
        if (awardedPl) {
          sowBreakdown.push({
            name: normName,
            percentage: Math.round((awardedPl.awardedSow || 0) * 100),
          });
        }
      }
    });

    sowBreakdown.sort((a, b) => b.percentage - a.percentage);

    const total = allSuppliersMap.size;
    const coveredCount = withPriceList.length;
    const pendingCount = withoutPriceList.length;

    return {
      total,
      coveredCount,
      pendingCount,
      sowBreakdown,
    };
  }, [dbSuppliers, pricelistsData?.pricelists, activeCategory]);

  const coverageStats = useMemo(() => {
    const rows = matrixData?.rows || [];
    if (rows.length === 0) {
      return { total: 0, covered: 0, missing: 0, percent: 0 };
    }
    const covered = rows.filter(
      (r) => r.lowestLandedPrice > 0 && !!r.lowestSupplier
    ).length;
    const total = rows.length;
    const missing = Math.max(0, total - covered);
    const percent = total > 0 ? Math.round((covered / total) * 100) : 0;
    return { total, covered, missing, percent };
  }, [matrixData?.rows]);

  return (
    <PageShell
      title="Price List & Sourcing Benchmark"
      subtitle="Quotation database, indexed raw materials, multi-round Landed Cost benchmark, and Master Schedule PVO."
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="default"
            size="sm"
            onClick={() => {
              setNewPlCategory(activeCategory);
              if (categorySuppliers.length > 0) {
                setNewPlSupplierId(categorySuppliers[0].id);
                if (categorySuppliers[0].incoterm) {
                  setNewPlIncoterm(categorySuppliers[0].incoterm);
                }
              } else if (dbSuppliers && dbSuppliers.length > 0) {
                setNewPlSupplierId(dbSuppliers[0].id);
              } else {
                setNewPlSupplierId("");
              }
              setIsNewPricelistOpen(true);
            }}
            className="text-xs font-semibold gap-1.5 cursor-pointer shadow-xs bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-3.5 h-3.5" />
            New Offer
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setImportSelectedSupplierId("");
              setSupplierValidationStatus({ status: "idle", message: "" });
              setImportPreviewItems([]);
              setImportFileName("");
              setImportDetectedFormat("");
              setIsImportModalOpen(true);
            }}
            className="text-xs font-medium gap-1.5 cursor-pointer bg-card hover:bg-muted"
          >
            <Upload className="w-3.5 h-3.5 text-primary" />
            Upload Offer (Excel)
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="text-xs font-medium gap-1.5 cursor-pointer bg-card hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-primary" />
                Templates & Export
                <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Supplier Templates
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={handleDownloadOfficialRfqTemplate}
                className="text-xs cursor-pointer gap-2 py-2"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <div>
                  <div className="font-medium text-foreground">Official RFQ ({activeCategory})</div>
                  <div className="text-[10px] text-muted-foreground">With Nordex catalog tower models</div>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={handleDownloadTabularTemplate}
                className="text-xs cursor-pointer gap-2 py-2"
              >
                <FileCheck className="w-4 h-4 text-blue-600" />
                <div>
                  <div className="font-medium text-foreground">Basic Tabular Template</div>
                  <div className="text-[10px] text-muted-foreground">Standard format for cables/fasteners</div>
                </div>
              </DropdownMenuItem>
              {activeCategory === "Cable Clamps" && (
                <DropdownMenuItem
                  onClick={handleDownloadMatrixTemplate}
                  className="text-xs cursor-pointer gap-2 py-2"
                >
                  <Layers className="w-4 h-4 text-purple-600" />
                  <div>
                    <div className="font-medium text-foreground">Clamp Matrix Template</div>
                    <div className="text-[10px] text-muted-foreground">Multi-model format with rubber inlay</div>
                  </div>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Data Export
              </DropdownMenuLabel>
              <DropdownMenuItem
                onClick={handleExportMatrixToExcel}
                className="text-xs cursor-pointer gap-2 py-2"
              >
                <Download className="w-4 h-4 text-primary" />
                <div>
                  <div className="font-medium text-foreground">Export Benchmark to Excel</div>
                  <div className="text-[10px] text-muted-foreground">Complete comparison with Landed DAP</div>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              refetchPricelists();
              refetchIndices();
              refetchMatrix();
              refetchPvo();
              toast.info("Data reloaded");
            }}
            className="text-xs font-medium h-9 w-9 p-0 cursor-pointer"
            title="Reload data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      }
    >
      {/* 1. COMPACT CANONICAL COMPONENT SELECTOR BAR */}
      {(() => {
        const filteredComponents = allComponents.filter((comp) => {
          if (destinationFilter !== "ALL" && comp.destination !== destinationFilter) {
            return false;
          }
          return true;
        });

        // Ensure currentComponent is in the filtered list
        const currentComponent =
          filteredComponents.find((c) => c.name === activeCategory) ||
          filteredComponents[0] ||
          allComponents[0];
        const currentIndex = filteredComponents.findIndex((c) => c.name === currentComponent.name);
        const prevComponent = currentIndex > 0 ? filteredComponents[currentIndex - 1] : null;
        const nextComponent = currentIndex >= 0 && currentIndex < filteredComponents.length - 1 ? filteredComponents[currentIndex + 1] : null;

        // Group filtered components by category
        const categoryMap: Record<string, InternalsComponentDef[]> = {};
        for (const comp of filteredComponents) {
          const cat = comp.category || "General";
          if (!categoryMap[cat]) categoryMap[cat] = [];
          categoryMap[cat].push(comp);
        }
        const groupedCategories = Object.entries(categoryMap);

        return (
          <div className="mb-5 p-3 sm:px-4 sm:py-3 rounded-xl border border-border/80 bg-card/90 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <Select key={destinationFilter} value={currentComponent.name} onValueChange={handleCategoryChange}>
                <SelectTrigger className="h-11 w-full sm:w-[340px] bg-background border-border/80 shadow-2xs rounded-xl px-3 hover:border-primary/50 transition-colors">
                  <div className="flex items-center gap-2.5 truncate text-left">
                    <div className="p-1.5 rounded-lg bg-primary/10 text-primary shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div className="flex flex-col truncate">
                      <span className="text-[13px] font-bold text-foreground truncate">
                        {currentComponent.name}
                      </span>
                      <span className="text-[10.5px] text-muted-foreground font-medium truncate">
                        {currentComponent.category}
                      </span>
                    </div>
                  </div>
                </SelectTrigger>
                <SelectContent className="max-h-[380px] w-[340px]">
                  {groupedCategories.map(([categoryName, comps]) => (
                    <SelectGroup key={categoryName}>
                      <SelectLabel className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground/90 px-2 py-1.5 bg-muted/30">
                        {categoryName}
                      </SelectLabel>
                      {comps.map((comp) => (
                        <SelectItem key={comp.id} value={comp.name} className="cursor-pointer py-1.5 px-2">
                          <span className="font-medium text-[13px] text-foreground">
                            {comp.name}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>

              {/* Prev / Next buttons */}
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!prevComponent}
                  onClick={() => prevComponent && handleCategoryChange(prevComponent.name)}
                  className="h-10 w-9 p-0 rounded-xl border-border/80 bg-background hover:bg-muted/80 disabled:opacity-30"
                  title={prevComponent ? `Previous: ${prevComponent.name}` : "First component"}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!nextComponent}
                  onClick={() => nextComponent && handleCategoryChange(nextComponent.name)}
                  className="h-10 w-9 p-0 rounded-xl border-border/80 bg-background hover:bg-muted/80 disabled:opacity-30"
                  title={nextComponent ? `Next: ${nextComponent.name}` : "Last component"}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Destination Filter Buttons */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-muted-foreground mr-1 flex items-center gap-1">
                <Filter className="w-3 h-3" /> Logistics:
              </span>
              <button
                type="button"
                onClick={() => handleDestinationFilterChange("ALL")}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${destinationFilter === "ALL"
                  ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                  : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted border border-border/60"
                  }`}
              >
                All ({allComponents.length})
              </button>
              <button
                type="button"
                onClick={() => handleDestinationFilterChange("Tower Manufacturer")}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${destinationFilter === "Tower Manufacturer"
                  ? "bg-blue-600 text-white shadow-xs font-semibold"
                  : "bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 border border-blue-500/20"
                  }`}
              >
                <span>Tower Manufacturer</span>
                <span className="text-[10px] font-mono opacity-80">
                  ({allComponents.filter((c) => c.destination === "Tower Manufacturer").length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleDestinationFilterChange("Direct to Site")}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${destinationFilter === "Direct to Site"
                  ? "bg-emerald-600 text-white shadow-xs font-semibold"
                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/20"
                  }`}
              >
                <span>Direct to Site</span>
                <span className="text-[10px] font-mono opacity-80">
                  ({allComponents.filter((c) => c.destination === "Direct to Site").length})
                </span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* 2. EXECUTIVE SOURCING SUMMARY STRIP */}
      <div className={`grid grid-cols-1 md:grid-cols-3 ${isCopperCategory ? "lg:grid-cols-4" : ""} gap-4 mb-6`}>
        {/* Card 1: Total Suppliers */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Total Suppliers
            </span>
            <div className="text-3xl font-bold tracking-tight text-foreground mt-2">
              {supplierCoverage.total > 0 ? supplierCoverage.total : "-"}
            </div>
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            {supplierCoverage.total > 0 ? `Registered for ${activeCategory}` : "-"}
          </div>
        </Card>

        {/* Card 2: Price List Coverage */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Price List Coverage
            </span>
            <div className="text-3xl font-bold tracking-tight text-foreground mt-2">
              {supplierCoverage.total > 0
                ? `${supplierCoverage.coveredCount} / ${supplierCoverage.total}`
                : "-"}
            </div>
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            {supplierCoverage.total > 0
              ? `${supplierCoverage.coveredCount} with · ${supplierCoverage.pendingCount} without`
              : "-"}
          </div>
        </Card>

        {/* Card 3: Share of Wallet (SOW) */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Share of Wallet (SOW)
            </span>
            <div className="text-xl font-bold tracking-tight text-foreground mt-2 truncate">
              {supplierCoverage.sowBreakdown.length > 0
                ? supplierCoverage.sowBreakdown.map((s) => `${s.name}: ${s.percentage}%`).join(" · ")
                : "-"}
            </div>
          </div>
          <div className="text-xs text-muted-foreground mt-2">
            {supplierCoverage.sowBreakdown.length > 0 ? "Allocated volume share" : "-"}
          </div>
        </Card>

        {/* Card 4 (Conditional): Copper LME Cash (Hedging) - Simple & No Icons */}
        {isCopperCategory && (
          <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between border-l-4 border-l-amber-500">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Copper LME Cash (Hedging)
              </span>
              <Badge variant="outline" className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40">
                LME Index
              </Badge>
            </div>
            {isEditingCopper ? (
              <div className="flex items-center gap-2 mt-2">
                <Input
                  type="number"
                  step="0.01"
                  className="h-8 text-base font-bold bg-background"
                  value={copperRateInput}
                  onChange={(e) => setCopperRateInput(e.target.value)}
                  autoFocus
                />
                <Button size="sm" className="h-8 px-2.5 font-medium" onClick={handleSaveCopper} disabled={updateCopperMutation.isPending}>
                  Save
                </Button>
                <Button size="sm" variant="ghost" className="h-8 px-2 font-medium" onClick={() => setIsEditingCopper(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <div className="flex items-baseline justify-between mt-2">
                <div className="text-2xl font-bold tracking-tight text-foreground">
                  {currentCopper.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-xs font-normal text-muted-foreground ml-1.5">€/100kg</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground hover:text-foreground cursor-pointer font-medium"
                  onClick={() => setIsEditingCopper(true)}
                >
                  Edit
                </Button>
              </div>
            )}
            <div className="text-xs text-muted-foreground mt-2">
              Impacts copper adder formulas dynamically
            </div>
          </Card>
        )}
      </div>

      {/* 3. MAIN INTERFACE: SUPPLIER PRICE LIST vs LOGISTICS AGREEMENTS */}
      <Tabs defaultValue="price_list" className="w-full">
        <TabsList className="grid grid-cols-2 max-w-md mb-4 bg-muted/60 p-1">
          <TabsTrigger value="price_list" className="text-xs font-semibold cursor-pointer">
            Supplier Price List
          </TabsTrigger>
          <TabsTrigger value="logistics" className="text-xs font-semibold cursor-pointer">
            Logistics Agreements
          </TabsTrigger>
        </TabsList>

        {/* ============================================================== */}
        {/* VIEW 1: SUPPLIER PRICE LIST (MATERIAL COST PER TOWER / ITEM)   */}
        {/* ============================================================== */}
        <TabsContent value="price_list" className="space-y-4">
          {/* Controls & Action Bar */}
          <Card className="p-3.5 bg-card/60 backdrop-blur-sm border-border">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Primary Search & View Mode */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-64 sm:w-72">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Search by tower, SAP or doc..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 text-xs h-8 bg-background"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm("")}
                      className="absolute right-2.5 top-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {matrixData?.availableCountries && matrixData.availableCountries.length > 0 && (
                  <>
                    <div className="inline-flex items-center rounded-md bg-muted/60 p-0.5 border border-border text-[11px]">
                      <button
                        type="button"
                        onClick={() => setPriceMatrixLayout("suppliers")}
                        className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                          priceMatrixLayout === "suppliers"
                            ? "bg-background text-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        By Country
                      </button>
                      <button
                        type="button"
                        onClick={() => setPriceMatrixLayout("countries")}
                        className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                          priceMatrixLayout === "countries"
                            ? "bg-primary text-primary-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        All Countries ({matrixData.availableCountries.length})
                      </button>
                    </div>

                    {priceMatrixLayout === "suppliers" && (
                      <Select
                        value={normalizeMatrixCountryName(destRegion) || matrixData.availableCountries[0].country}
                        onValueChange={(val) => setDestRegion(val)}
                      >
                        <SelectTrigger className="h-8 w-[220px] text-xs bg-background">
                          <Globe className="w-3.5 h-3.5 text-primary mr-1.5 shrink-0" />
                          <SelectValue placeholder="Select country..." />
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {matrixData.availableCountries.map((c) => (
                            <SelectItem key={c.country} value={c.country} className="text-xs">
                              {c.country} ({c.incoterm})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </>
                )}

                {matrixData?.rows && matrixData.rows.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
                    onClick={handleExportMatrixToExcel}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Excel
                  </Button>
                )}

                <Button
                  variant="default"
                  size="sm"
                  className="h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
                  onClick={() => {
                    setImportSelectedSupplierId("");
                    setSupplierValidationStatus({ status: "idle", message: "" });
                    setImportPreviewItems([]);
                    setImportFileName("");
                    setImportDetectedFormat("");
                    setIsImportModalOpen(true);
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Excel
                </Button>
              </div>
            </div>
          </Card>

          {/* Multi-Currency FX Bar + Tower/FET & INT/NAT Controls for Anchor Cage */}
          {activeCategory === "Anchor Cage" && (
            <Card className="p-3 bg-blue-500/5 border-blue-500/25 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {/* View Mode Toggle: By Tower vs By FET */}
                  <div className="inline-flex items-center rounded-md bg-background p-0.5 border border-border text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorCageView("tower");
                        setExpandedKitRows({});
                      }}
                      className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${anchorCageView === "tower"
                        ? "bg-primary text-primary-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      By Tower Model
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorCageView("fet");
                        setExpandedKitRows({});
                      }}
                      className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${anchorCageView === "fet"
                        ? "bg-primary text-primary-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                        }`}
                    >
                      By FET Catalog
                    </button>
                  </div>

                  {/* INT vs NAT Selector (when viewing by Tower) */}
                  {anchorCageView === "tower" && (
                    <div className="inline-flex items-center rounded-md bg-background p-0.5 border border-border text-[11px]">
                      <button
                        type="button"
                        onClick={() => setAnchorCageRegion("INT")}
                        className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${anchorCageRegion === "INT"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                          }`}
                      >
                        INT (Rest of World)
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnchorCageRegion("NAT")}
                        className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${anchorCageRegion === "NAT"
                          ? "bg-blue-600 text-white shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                          }`}
                      >
                        NAT (Germany &amp; Austria)
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="flex items-center gap-1.5 bg-background px-2 py-1 rounded border border-border">
                    <span className="text-[10.5px] font-semibold text-muted-foreground">1 EUR =</span>
                    <input
                      type="number"
                      step="0.0001"
                      value={eurUsdInput}
                      onChange={(e) => setEurUsdInput(e.target.value)}
                      className="w-16 text-xs font-mono font-bold text-foreground bg-transparent focus:outline-none text-right"
                    />
                    <span className="text-[10.5px] font-bold text-blue-600">USD</span>
                  </div>

                  <div className="flex items-center gap-1.5 bg-background px-2 py-1 rounded border border-border">
                    <span className="text-[10.5px] font-semibold text-muted-foreground">1 EUR =</span>
                    <input
                      type="number"
                      step="0.0001"
                      value={eurCnyInput}
                      onChange={(e) => setEurCnyInput(e.target.value)}
                      className="w-16 text-xs font-mono font-bold text-foreground bg-transparent focus:outline-none text-right"
                    />
                    <span className="text-[10.5px] font-bold text-amber-600">CNY</span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isSavingFx}
                    onClick={() => void handleSaveFxRates()}
                    className="h-7 text-[11px] gap-1 cursor-pointer"
                  >
                    <Save className="w-3 h-3" />
                    {isSavingFx ? "Saving..." : "Apply FX"}
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={isSyncingFx}
                    onClick={() => void handleSyncLiveFx()}
                    className="h-7 text-[11px] gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${isSyncingFx ? "animate-spin" : ""}`} />
                    {isSyncingFx ? "Syncing..." : "Sync Live FX"}
                  </Button>

                  <a
                    href="https://www.xe.com/currencyconverter/"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-semibold text-primary hover:underline px-1.5"
                  >
                    XE.com ↗
                  </a>
                </div>
              </div>
              <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  Click any tower row to expand the 6-piece Anchor Cage BOM (SAP Ref., Part-Nr, Qty, Unit Price). Finework multi-currency offers (EUR/USD/CNY) auto-select the cheapest currency in EUR.
                </span>
              </div>
            </Card>
          )}

          {/* Service Lift Configuration Bar (Base Norm + Project Add-ons) */}
          {activeCategory === "Service Lift" && activeCategoryPricelists.length > 0 && (
            <Card className="p-3.5 bg-blue-500/5 border-blue-500/25 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* 1. Base Lift Norm Toggle */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Lift Standard:
                  </span>
                  <div className="inline-flex flex-wrap items-center rounded-lg bg-background p-0.5 border border-border text-xs">
                    {SERVICE_LIFT_NORMS.map((normOpt) => (
                      <button
                        key={normOpt.key}
                        type="button"
                        onClick={() => setServiceLiftNorm(normOpt.key)}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                          serviceLiftNorm === normOpt.key
                            ? "bg-primary text-primary-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {normOpt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Optional Project Add-ons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Project Add-ons:
                  </span>
                  {SERVICE_LIFT_ADDONS.map((addon) => {
                    const isSelected = serviceLiftAddons.includes(addon.key);
                    return (
                      <button
                        key={addon.key}
                        type="button"
                        onClick={() =>
                          setServiceLiftAddons((prev) =>
                            prev.includes(addon.key)
                              ? prev.filter((k) => k !== addon.key)
                              : [...prev, addon.key]
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                            : "bg-background text-foreground/85 border-border hover:border-primary/50"
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-xs flex items-center justify-center border ${
                            isSelected
                              ? "bg-white/20 border-white/60 text-white"
                              : "border-muted-foreground/40"
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5" />}
                        </span>
                        {addon.label}
                      </button>
                    );
                  })}
                  {serviceLiftAddons.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setServiceLiftAddons([])}
                      className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline px-1 cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  Prices dynamically combine the selected base lift standard with active project add-ons per Master Schedule tower (preserving 50Hz/60Hz &amp; NCV/CCV variants).
                </span>
              </div>
            </Card>
          )}

          {isFireDetectionCategory(activeCategory) && (
            <Card className="p-3 rounded-xl border border-border bg-muted/25 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Customer Scope Selection:
                  </span>
                  <div className="inline-flex flex-wrap items-center rounded-lg bg-background p-0.5 border border-border text-xs">
                    {FIRE_SYSTEM_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFireSystemSelection(opt.id)}
                        className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                          fireSystemSelection === opt.id
                            ? "bg-primary text-primary-foreground shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>
                  A = Fire Detection System · B = Fire Extinction System (EXW, individual SAP-No. per cable; Both sums A + B automatically).
                </span>
              </div>
            </Card>
          )}

          {isTowerLightingCategory(activeCategory) && (
            <Card className="p-3 rounded-xl border border-border bg-muted/25">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Incoterm selector */}
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Incoterm:
                    </span>
                    <select
                      value={lightingIncotermMode}
                      onChange={(e) =>
                        setLightingIncotermMode(e.target.value as TowerLightingIncotermMode)
                      }
                      className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    >
                      <option value="DAP">DAP</option>
                      <option value="EXW">EXW</option>
                      <option value="FCA">FCA Shanghai</option>
                    </select>
                  </div>

                  {/* Standardized Country selector (always visible; disabled with clear label when EXW/FCA) */}
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Country:
                    </span>
                    {lightingIncotermMode === "DAP" ? (
                      <select
                        value={lightingCountry}
                        onChange={(e) => {
                          setLightingCountry(e.target.value);
                          setLightingHubKey(null);
                        }}
                        className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        {TOWER_LIGHTING_COUNTRY_GROUPS.map((group) => (
                          <option key={group.country} value={group.country}>
                            {group.country}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        disabled
                        value="fixed"
                        className="h-8 rounded-md border border-border/70 bg-muted/60 px-2.5 text-xs font-medium text-muted-foreground cursor-not-allowed"
                      >
                        <option value="fixed">
                          {lightingIncotermMode === "EXW"
                            ? "Ex Works (Origin)"
                            : "Shanghai (Fixed)"}
                        </option>
                      </select>
                    )}
                  </div>

                  {/* Conditional TM / Hub pills (only for DAP countries with >1 TM route: China, Turkey) */}
                  {lightingIncotermMode === "DAP" &&
                    activeLightingCountryGroup &&
                    activeLightingCountryGroup.routes.length > 1 && (
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          TM / Hub:
                        </span>
                        <div className="inline-flex flex-wrap items-center rounded-lg bg-background p-0.5 border border-border text-xs">
                          {activeLightingCountryGroup.routes.map((route) => {
                            const isActive = lightingDestinationKey === route.key;
                            return (
                              <button
                                key={route.key}
                                type="button"
                                onClick={() => setLightingHubKey(route.key)}
                                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                                  isActive
                                    ? "bg-primary text-primary-foreground shadow-2xs"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                              >
                                {route.hubLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>

                {/* Volume Tier selector */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Volume:
                  </span>
                  <div className="inline-flex items-center rounded-lg bg-background p-0.5 border border-border text-xs">
                    <button
                      type="button"
                      onClick={() => setLightingVolumeTier("lt5")}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        lightingVolumeTier === "lt5"
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      1–4 sets
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightingVolumeTier("gte5")}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        lightingVolumeTier === "gte5"
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      5–9 sets
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightingVolumeTier("gte10")}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                        lightingVolumeTier === "gte10"
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      &ge; 10 sets
                    </button>
                  </div>
                </div>
              </div>
            </Card>
          )}

          {/* Onboarding Empty State if 0 Pricelists */}
          {activeCategoryPricelists.length === 0 ? (
            <Card className="p-8 border-dashed border-2 text-center bg-card/40 my-2">
              <div className="max-w-xl mx-auto space-y-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    No price lists recorded for {CATEGORY_NAMES_MAP[activeCategory] || activeCategory}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Upload a definitive supplier price list or create a new one to populate material costs by tower model.
                  </p>
                </div>

                <div className="flex items-center justify-center pt-2">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => {
                      setImportSelectedSupplierId("");
                      setSupplierValidationStatus({ status: "idle", message: "" });
                      setImportPreviewItems([]);
                      setImportFileName("");
                      setImportDetectedFormat("");
                      setIsImportModalOpen(true);
                    }}
                    className="gap-1.5 text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Excel (.xlsx)
                  </Button>
                </div>
              </div>
            </Card>
          ) : activeCategory === "Tower Door" &&
            matrixData?.rows &&
            matrixData.rows.some((r) => Boolean(r.towerDoorMeta)) ? (
            <Card className="overflow-hidden border-border">
              <div className="overflow-x-auto max-h-[640px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                    <tr>
                      <th className="p-3 font-semibold text-muted-foreground w-24">Code</th>
                      <th className="p-3 font-semibold text-muted-foreground min-w-[290px] border-l">
                        Canonical TCO Variant
                      </th>
                      <th className="p-3 font-semibold text-muted-foreground text-center w-24 border-l">
                        Security
                      </th>
                      <th className="p-3 font-semibold text-muted-foreground text-center w-40 border-l">
                        Panic Device
                      </th>
                      <th className="p-3 font-semibold text-muted-foreground text-center w-28 border-l">
                        Lock Type
                      </th>
                      <th className="p-3 font-semibold text-muted-foreground text-center w-36 border-l">
                        Tower Scope
                      </th>
                      {matrixData.suppliers.map((sup) => {
                        const colKey = sup.key || sup.name;
                        const inc = (sup.incoterm || "EXW").toUpperCase();
                        const incClass =
                          inc === "DAP"
                            ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                            : inc === "EXW"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800";
                        return (
                          <th
                            key={colKey}
                            className={`p-3 font-semibold text-center border-l min-w-[175px] ${
                              sup.isAwarded
                                ? "bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400"
                                : "text-muted-foreground"
                            }`}
                          >
                            <div className="flex flex-col items-center gap-1.5">
                              <div className="flex items-center justify-center gap-1">
                                <span className="font-bold text-foreground text-xs">{sup.name}</span>
                                {sup.isAwarded && (
                                  <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-4 shrink-0 font-medium">
                                    {(sup.awardedSow * 100).toFixed(0)}% SOW
                                  </Badge>
                                )}
                              </div>
                              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                {(sup.site || sup.country) && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted/80 text-muted-foreground border border-border/80">
                                    <Building2 className="w-2.5 h-2.5 shrink-0 text-muted-foreground/70" />
                                    {sup.site || sup.country}
                                  </span>
                                )}
                                {sup.id && !isTowerLightingCategory(activeCategory) ? (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        title="Click to change supplier Incoterm"
                                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border cursor-pointer hover:opacity-85 ${incClass}`}
                                      >
                                        {inc}
                                        <ChevronDown className="w-2.5 h-2.5 opacity-70" />
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="center" className="min-w-[110px]">
                                      <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">
                                        Incoterm
                                      </DropdownMenuLabel>
                                      {(["EXW", "FCA", "CPT", "DAP", "DDP"] as const).map((code) => (
                                        <DropdownMenuItem
                                          key={code}
                                          className="text-xs font-mono font-bold cursor-pointer justify-between"
                                          onClick={() => {
                                            if (sup.id && code !== inc) {
                                              updatePricelistIncotermMutation.mutate({
                                                id: sup.id,
                                                incoterm: code,
                                              });
                                            }
                                          }}
                                        >
                                          <span>{code}</span>
                                          {code === inc && <Check className="w-3 h-3 text-primary" />}
                                        </DropdownMenuItem>
                                      ))}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                ) : (
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border ${incClass}`}
                                  >
                                    {inc}
                                  </span>
                                )}
                              </div>
                              {sup.id && (
                                <div className="flex items-center justify-center w-full">
                                  {editingLeadTimePlId === sup.id ? (
                                    <div className="inline-flex items-center gap-1 bg-background border border-primary/40 rounded px-1 py-0.5">
                                      <Input
                                        type="number"
                                        min={0}
                                        max={104}
                                        placeholder="wks"
                                        value={editingLeadTimeVal}
                                        onChange={(e) => setEditingLeadTimeVal(e.target.value)}
                                        className="h-5 w-14 text-[10px] px-1 text-center font-mono"
                                        autoFocus
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter" && sup.id) {
                                            const trimmed = editingLeadTimeVal.trim();
                                            const parsed = trimmed === "" ? null : parseInt(trimmed, 10);
                                            if (parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 104)) {
                                              toast.error("Enter a valid number of weeks (0–104).");
                                              return;
                                            }
                                            updatePricelistLeadTimeMutation.mutate({ id: sup.id, productionTimeWeeks: parsed });
                                          } else if (e.key === "Escape") {
                                            setEditingLeadTimePlId(null);
                                          }
                                        }}
                                      />
                                      <button
                                        type="button"
                                        className="text-emerald-600 hover:text-emerald-700 p-0.5"
                                        title="Save production lead time"
                                        onClick={() => {
                                          if (!sup.id) return;
                                          const trimmed = editingLeadTimeVal.trim();
                                          const parsed = trimmed === "" ? null : parseInt(trimmed, 10);
                                          if (parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 104)) {
                                            toast.error("Enter a valid number of weeks (0–104).");
                                            return;
                                          }
                                          updatePricelistLeadTimeMutation.mutate({ id: sup.id, productionTimeWeeks: parsed });
                                        }}
                                      >
                                        <Check className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        className="text-muted-foreground hover:text-foreground p-0.5"
                                        title="Cancel"
                                        onClick={() => setEditingLeadTimePlId(null)}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!sup.id) return;
                                        setEditingLeadTimePlId(sup.id);
                                        setEditingLeadTimeVal(
                                          sup.productionTimeWeeks !== null && sup.productionTimeWeeks !== undefined
                                            ? String(sup.productionTimeWeeks)
                                            : ""
                                        );
                                      }}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                                        sup.productionTimeLabel || (sup.productionTimeWeeks !== null && sup.productionTimeWeeks !== undefined)
                                          ? "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
                                          : "bg-muted/40 text-muted-foreground border-dashed border-border hover:border-primary/50 hover:text-foreground"
                                      }`}
                                    >
                                      <Clock className="w-2.5 h-2.5 shrink-0" />
                                      {sup.productionTimeLabel
                                        ? sup.productionTimeLabel
                                        : sup.productionTimeWeeks !== null && sup.productionTimeWeeks !== undefined
                                          ? `Prod: ${sup.productionTimeWeeks} wks`
                                          : "Set Prod. Time"}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredMatrixRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6 + matrixData.suppliers.length}
                          className="p-12 text-center text-muted-foreground"
                        >
                          No Tower Door variants match your search.
                        </td>
                      </tr>
                    ) : (
                      filteredMatrixRows.map((row) => {
                        const meta = row.towerDoorMeta;
                        if (!meta) return null;
                        return (
                          <tr key={meta.code} className="hover:bg-muted/30 transition-colors">
                            <td className="p-3 font-mono font-bold text-foreground whitespace-nowrap">
                              <Badge variant="outline" className="font-mono text-[11px] px-2 py-0.5 bg-background">
                                {meta.code}
                              </Badge>
                            </td>
                            <td className="p-3 border-l font-medium text-foreground">
                              {meta.canonicalLabel}
                            </td>
                            <td className="p-3 text-center border-l">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-mono font-bold border ${
                                  meta.securityClass === "RC4"
                                    ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                                    : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                                }`}
                              >
                                {meta.securityClass}
                              </span>
                            </td>
                            <td className="p-3 text-center border-l text-foreground/90 whitespace-nowrap">
                              {meta.panicDevice}
                            </td>
                            <td className="p-3 text-center border-l text-foreground/90 whitespace-nowrap">
                              {meta.lockType}
                            </td>
                            <td className="p-3 text-center border-l whitespace-nowrap">
                              <Badge
                                variant="secondary"
                                className={`text-[10px] font-medium ${
                                  meta.towerScope === "Steel Only"
                                    ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                    : meta.towerScope === "Hybrid (Bögl)"
                                      ? "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300"
                                      : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                }`}
                              >
                                {meta.towerScope}
                              </Badge>
                            </td>
                            {matrixData.suppliers.map((sup) => {
                              const colKey = sup.key || sup.name;
                              const quote = row.quotes[colKey] || row.quotes[sup.name];
                              const isNotAvail = quote?.availability === "not_available";
                              const hasPrice = Boolean(quote && !isNotAvail && quote.landedDap > 0);
                              return (
                                <td
                                  key={colKey}
                                  className={`p-3 text-center border-l font-mono ${
                                    hasPrice && quote?.isLowest && matrixData.suppliers.length > 1
                                      ? "bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300"
                                      : ""
                                  }`}
                                >
                                  {isNotAvail ? (
                                    <Badge
                                      variant="outline"
                                      className="text-[10.5px] font-sans font-medium bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800"
                                    >
                                      Not available
                                    </Badge>
                                  ) : hasPrice && quote ? (
                                    <div className="flex flex-col items-center gap-0.5">
                                      <span className="font-semibold text-[13px] text-foreground">
                                        {quote.landedDap.toLocaleString("en-US", {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                        })}{" "}
                                        €
                                      </span>
                                      {quote.isLowest && matrixData.suppliers.length > 1 && (
                                        <span className="text-[9.5px] font-sans font-semibold text-emerald-600">
                                          Best Offer
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-muted-foreground/70 italic font-sans text-[11px]">
                                      — Not Offered —
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : priceMatrixLayout === "countries" &&
            matrixData?.availableCountries &&
            matrixData.availableCountries.length > 0 ? (
            <Card className="overflow-hidden border-border">
              <div className="overflow-x-auto max-h-[640px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                    <tr>
                      <th className="p-3 font-semibold text-muted-foreground min-w-[320px] sticky left-0 bg-muted/95 z-20 border-r">
                        Full Tower
                      </th>
                      <th className="p-3 font-semibold text-muted-foreground text-center min-w-[120px] border-r">
                        SAP-No.
                      </th>
                      {filteredMatrixRows.some((r) => r.productionTimeMinWeeks != null || r.productionTimeMaxWeeks != null) && (
                        <th className="p-3 font-semibold text-muted-foreground text-center min-w-[130px] border-r">
                          Lead Time
                        </th>
                      )}
                      {matrixData.availableCountries.map((c) => {
                        const inc = c.incoterm.toUpperCase();
                        const incClass =
                          inc === "DAP"
                            ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                            : inc === "EXW"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                              : inc === "CPT"
                                ? "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300 border-violet-200 dark:border-violet-800"
                                : inc === "FCA"
                                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                  : "bg-muted text-muted-foreground border-border";
                        return (
                          <th
                            key={c.country}
                            className="p-2.5 font-semibold text-center border-l min-w-[115px]"
                          >
                            <div className="flex flex-col items-center gap-1">
                              <span className="font-bold text-foreground text-xs">{c.country}</span>
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border ${incClass}`}
                              >
                                {inc}
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredMatrixRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={
                            matrixData.availableCountries.length +
                            (filteredMatrixRows.some((r) => r.productionTimeMinWeeks != null || r.productionTimeMaxWeeks != null) ? 3 : 2)
                          }
                          className="p-12 text-center text-muted-foreground"
                        >
                          No towers found matching your search.
                        </td>
                      </tr>
                    ) : (
                      filteredMatrixRows.map((row, idx) => {
                        const firstQuoteWithCountries = Object.values(row.quotes || {}).find(
                          (q) => q.countryPrices && Object.keys(q.countryPrices).length > 0
                        );
                        const cp = firstQuoteWithCountries?.countryPrices || {};
                        return (
                          <tr key={`${row.fullTowerName || row.towerModel}-${idx}`} className="hover:bg-muted/30 transition-colors">
                            <td className="p-3 sticky left-0 bg-card z-10 border-r min-w-[320px]">
                              <div className="font-semibold text-[13px] leading-snug text-foreground">
                                {row.fullTowerName || row.towerModel}
                              </div>
                            </td>
                            <td className="p-3 text-center border-r font-mono text-[12px] text-foreground whitespace-nowrap">
                              {row.sapCode && row.sapCode !== "-" ? row.sapCode : <span className="text-muted-foreground">-</span>}
                            </td>
                            {filteredMatrixRows.some((r) => r.productionTimeMinWeeks != null || r.productionTimeMaxWeeks != null) && (
                              <td className="p-3 text-center border-r whitespace-nowrap">
                                {row.productionTimeMinWeeks != null && row.productionTimeMaxWeeks != null ? (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-mono font-semibold border ${
                                      (row.norm || "").toUpperCase().includes("UL")
                                        ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                                        : "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
                                    }`}
                                  >
                                    <Clock className="w-2.5 h-2.5 shrink-0" />
                                    {row.productionTimeMinWeeks}–{row.productionTimeMaxWeeks} wks ({(row.norm || "IEC").toUpperCase()})
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </td>
                            )}
                            {matrixData.availableCountries?.map((c) => {
                              const entry = cp[c.country];
                              return (
                                <td key={c.country} className="p-2.5 text-center border-l font-mono">
                                  {entry && entry.price > 0 ? (
                                    <span className="font-semibold text-foreground">
                                      {entry.price.toLocaleString("en-US", {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}{" "}
                                      €
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">-</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <Card className="overflow-hidden border-border">
              <div className="overflow-x-auto max-h-[640px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                    <tr>
                      <th className="p-3 font-semibold text-muted-foreground min-w-[260px]">
                        {(matrixData?.availableCountries && matrixData.availableCountries.length > 0) ||
                        activeCategory === "Service Lift" ||
                        isTowerLightingCategory(activeCategory)
                          ? "Full Tower"
                          : "Tower / Model"}
                      </th>
                      {matrixData?.availableCountries && matrixData.availableCountries.length > 0 && (
                        <th className="p-3 font-semibold text-muted-foreground text-center w-32 border-l">
                          SAP-No.
                        </th>
                      )}
                      {matrixData?.availableCountries &&
                        matrixData.availableCountries.length > 0 &&
                        filteredMatrixRows.some((r) => r.productionTimeMinWeeks != null || r.productionTimeMaxWeeks != null) && (
                          <th className="p-3 font-semibold text-muted-foreground text-center w-36 border-l">
                            Lead Time
                          </th>
                        )}
                      {!isTowerLightingCategory(activeCategory) && (
                        <th className="p-3 font-semibold text-muted-foreground text-center w-28 border-l">
                          Quantity / Items
                        </th>
                      )}

                      {/* 1 Column per Supplier Offer */}
                      {matrixData?.suppliers.map((sup) => {
                        const colKey = sup.key || sup.name;
                        const incoterm = (sup.incoterm || "FCA").toUpperCase();
                        const isDap = incoterm === "DAP";
                        const isFca = incoterm === "FCA";
                        const isExw = incoterm === "EXW";
                        const isCpt = incoterm === "CPT";

                        if (isTowerLightingCategory(activeCategory)) {
                          let activeIncotermLabel = "N/A";
                          let activeLeadTimeDays: number | null = null;
                          for (const r of matrixData?.rows || []) {
                            const q = r.quotes[colKey] || r.quotes[sup.name];
                            if (!q?.lightingPrices) continue;
                            const c = computeTowerLightingConfiguredPrice(q.lightingPrices, {
                              volumeTier: lightingVolumeTier,
                              destinationKey: lightingDestinationKey,
                            });
                            if (c.available && c.priceEur !== null) {
                              activeIncotermLabel = c.incoterm || incoterm;
                              activeLeadTimeDays = c.leadTimeDays;
                              break;
                            }
                          }
                          const leadTimeLabel =
                            activeLeadTimeDays !== null
                              ? `${activeLeadTimeDays} days`
                              : sup.productionTimeLabel
                                ? sup.productionTimeLabel
                                : sup.productionTimeWeeks !== null && sup.productionTimeWeeks !== undefined
                                  ? `${sup.productionTimeWeeks} wks`
                                  : "N/A";

                          return (
                            <th
                              key={colKey}
                              className={`p-3 font-semibold text-center border-l min-w-[175px] align-top ${
                                sup.isAwarded
                                  ? "bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <div className="flex flex-col items-center gap-1.5">
                                <div className="flex items-center justify-center gap-1.5 w-full">
                                  <span
                                    className="font-bold text-foreground text-xs truncate max-w-[155px]"
                                    title={sup.name}
                                  >
                                    {sup.name}
                                  </span>
                                  {sup.isAwarded && (
                                    <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-4 shrink-0 font-medium">
                                      {(sup.awardedSow * 100).toFixed(0)}% SOW
                                    </Badge>
                                  )}
                                </div>
                                <div className="w-full border-t border-border/60 pt-1.5 space-y-0.5 text-[11px] font-normal">
                                  <div className="flex items-center justify-center gap-1">
                                    <span className="text-muted-foreground">Incoterm:</span>
                                    <span
                                      className={`font-mono font-semibold ${
                                        activeIncotermLabel === "N/A"
                                          ? "text-muted-foreground/70"
                                          : "text-foreground"
                                      }`}
                                    >
                                      {activeIncotermLabel}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-center gap-1">
                                    <span className="text-muted-foreground">Lead Time:</span>
                                    <span
                                      className={`font-mono font-semibold ${
                                        leadTimeLabel === "N/A"
                                          ? "text-muted-foreground/70"
                                          : "text-foreground"
                                      }`}
                                    >
                                      {leadTimeLabel}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </th>
                          );
                        }

                        return (
                          <th
                            key={colKey}
                            className={`p-3 font-semibold text-center border-l min-w-[175px] ${sup.isAwarded
                              ? "bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400"
                              : "text-muted-foreground"
                              }`}
                          >
                            <div className="flex flex-col items-center gap-1.5">
                              {/* Supplier Name & SOW */}
                              <div className="flex items-center justify-center gap-1 w-full">
                                <span className="font-bold text-foreground text-xs truncate max-w-[150px]" title={sup.name}>
                                  {sup.name}
                                </span>
                                {sup.isAwarded && (
                                  <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-4 shrink-0 font-medium">
                                    {(sup.awardedSow * 100).toFixed(0)}% SOW
                                  </Badge>
                                )}
                              </div>

                              {/* Logistics Pills: Site & Incoterm side by side */}
                              <div className="flex items-center justify-center gap-1.5 w-full flex-wrap">
                                {(sup.site || sup.country) && (
                                  <span
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted/80 text-muted-foreground border border-border/80 max-w-[115px] truncate"
                                    title={sup.site || sup.country}
                                  >
                                    <Building2 className="w-2.5 h-2.5 shrink-0 text-muted-foreground/70" />
                                    <span className="truncate">{sup.site || sup.country}</span>
                                  </span>
                                )}

                                {sup.id && !isTowerLightingCategory(activeCategory) ? (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        title="Click to change supplier Incoterm"
                                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border cursor-pointer hover:opacity-85 ${isDap
                                          ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                                          : isExw
                                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                            : isCpt
                                              ? "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300 border-violet-200 dark:border-violet-800"
                                              : isFca
                                                ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                                : "bg-muted text-muted-foreground border-border"
                                          }`}
                                      >
                                        {incoterm}
                                        <ChevronDown className="w-2.5 h-2.5 opacity-70" />
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="center" className="min-w-[110px]">
                                      <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">
                                        Incoterm
                                      </DropdownMenuLabel>
                                      {(["EXW", "FCA", "CPT", "DAP", "DDP"] as const).map((code) => (
                                        <DropdownMenuItem
                                          key={code}
                                          className="text-xs font-mono font-bold cursor-pointer justify-between"
                                          onClick={() => {
                                            if (sup.id && code !== incoterm) {
                                              updatePricelistIncotermMutation.mutate({
                                                id: sup.id,
                                                incoterm: code,
                                              });
                                            }
                                          }}
                                        >
                                          <span>{code}</span>
                                          {code === incoterm && <Check className="w-3 h-3 text-primary" />}
                                        </DropdownMenuItem>
                                      ))}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                ) : (
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase border ${isDap
                                      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                                      : isExw
                                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                                        : isCpt
                                          ? "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300 border-violet-200 dark:border-violet-800"
                                          : isFca
                                            ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800"
                                            : "bg-muted text-muted-foreground border-border"
                                      }`}
                                  >
                                    {incoterm}
                                  </span>
                                )}
                              </div>

                              {/* Buyer-defined Production Lead Time (weeks) */}
                              {sup.id && (
                                <div className="flex items-center justify-center w-full">
                                  {editingLeadTimePlId === sup.id ? (
                                    <div className="inline-flex items-center gap-1 bg-background border border-primary/40 rounded px-1 py-0.5">
                                      <Input
                                        type="number"
                                        min={0}
                                        max={104}
                                        placeholder="wks"
                                        value={editingLeadTimeVal}
                                        onChange={(e) => setEditingLeadTimeVal(e.target.value)}
                                        className="h-5 w-14 text-[10px] px-1 text-center font-mono"
                                        autoFocus
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter" && sup.id) {
                                            const trimmed = editingLeadTimeVal.trim();
                                            const parsed = trimmed === "" ? null : parseInt(trimmed, 10);
                                            if (parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 104)) {
                                              toast.error("Enter a valid number of weeks (0–104).");
                                              return;
                                            }
                                            updatePricelistLeadTimeMutation.mutate({
                                              id: sup.id,
                                              productionTimeWeeks: parsed,
                                            });
                                          } else if (e.key === "Escape") {
                                            setEditingLeadTimePlId(null);
                                          }
                                        }}
                                      />
                                      <button
                                        type="button"
                                        className="text-emerald-600 hover:text-emerald-700 p-0.5"
                                        title="Save production lead time"
                                        disabled={updatePricelistLeadTimeMutation.isPending}
                                        onClick={() => {
                                          if (!sup.id) return;
                                          const trimmed = editingLeadTimeVal.trim();
                                          const parsed = trimmed === "" ? null : parseInt(trimmed, 10);
                                          if (parsed !== null && (Number.isNaN(parsed) || parsed < 0 || parsed > 104)) {
                                            toast.error("Enter a valid number of weeks (0–104).");
                                            return;
                                          }
                                          updatePricelistLeadTimeMutation.mutate({
                                            id: sup.id,
                                            productionTimeWeeks: parsed,
                                          });
                                        }}
                                      >
                                        <Check className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        className="text-muted-foreground hover:text-foreground p-0.5"
                                        title="Cancel"
                                        onClick={() => setEditingLeadTimePlId(null)}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!sup.id) return;
                                        setEditingLeadTimePlId(sup.id);
                                        setEditingLeadTimeVal(
                                          sup.productionTimeWeeks !== null && sup.productionTimeWeeks !== undefined
                                            ? String(sup.productionTimeWeeks)
                                            : ""
                                        );
                                      }}
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
                                        sup.productionTimeLabel || (sup.productionTimeWeeks !== null && sup.productionTimeWeeks !== undefined)
                                          ? "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
                                          : "bg-muted/40 text-muted-foreground border-dashed border-border hover:border-primary/50 hover:text-foreground"
                                      }`}
                                      title="Click to edit buyer-defined manufacturing lead time (weeks)"
                                    >
                                      <Clock className="w-2.5 h-2.5 shrink-0" />
                                      {sup.productionTimeLabel
                                        ? sup.productionTimeLabel
                                        : sup.productionTimeWeeks !== null && sup.productionTimeWeeks !== undefined
                                          ? `Prod: ${sup.productionTimeWeeks} wks`
                                          : "Set Prod. Time"}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredMatrixRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={
                            (matrixData?.suppliers.length || 0) +
                            (matrixData?.availableCountries && matrixData.availableCountries.length > 0
                              ? filteredMatrixRows.some((r) => r.productionTimeMinWeeks != null || r.productionTimeMaxWeeks != null)
                                ? 4
                                : 3
                              : isTowerLightingCategory(activeCategory)
                                ? 1
                                : 2)
                          }
                          className="p-12 text-center text-muted-foreground"
                        >
                          <p className="text-sm font-semibold text-foreground">No towers or components found</p>
                          <p className="text-xs text-muted-foreground mt-1">Try resetting search term.</p>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs mt-3 cursor-pointer"
                            onClick={() => setSearchTerm("")}
                          >
                            Reset Filters
                          </Button>
                        </td>
                      </tr>
                    ) : (
                      filteredMatrixRows.map((row, rIdx) => {
                        const rowKey = `${row.fullTowerName || row.towerModel || rIdx}-${row.fetType || ""}-${rIdx}`;
                        const hasKitBreakdown = Boolean(row.subItems && row.subItems.length > 1);
                        const isKitExpanded = Boolean(expandedKitRows[rowKey]);
                        const isTcsNoCage = row.anchorCageScope === "not_required_tcs";
                        const isUsCustomerScope = row.anchorCageScope === "customer_scope_us";
                        const isRowLiftMatrix =
                          activeCategory === "Service Lift" &&
                          Object.values(row.quotes || {}).some((q) => Boolean(q.liftPrices));
                        const isRowFireMatrix =
                          isFireDetectionCategory(activeCategory) &&
                          Object.values(row.quotes || {}).some((q) => Boolean(q.fireSystemPrices));

                        const liftCalcByCol = new Map<
                          string,
                          ReturnType<typeof computeServiceLiftConfiguredPrice>
                        >();
                        let minLiftConfigured = Infinity;
                        let liftOfferedCount = 0;

                        if (isRowLiftMatrix && matrixData?.suppliers) {
                          for (const sup of matrixData.suppliers) {
                            const colKey = sup.key || sup.name;
                            const q = row.quotes[colKey] || row.quotes[sup.name];
                            const calc = computeServiceLiftConfiguredPrice(
                              q?.liftPrices,
                              serviceLiftNorm,
                              serviceLiftAddons
                            );
                            liftCalcByCol.set(colKey, calc);
                            if (calc.isOffered) {
                              liftOfferedCount++;
                              if (calc.totalPrice < minLiftConfigured) {
                                minLiftConfigured = calc.totalPrice;
                              }
                            }
                          }
                        }

                        return (
                          <Fragment key={rowKey}>
                            <tr
                              onClick={() => {
                                if (hasKitBreakdown) {
                                  setExpandedKitRows((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
                                }
                              }}
                              className={`hover:bg-muted/30 transition-colors ${hasKitBreakdown ? "cursor-pointer" : ""} ${isTcsNoCage ? "opacity-70" : ""}`}
                            >
                              {/* Tower / FET */}
                              <td className="p-3 text-foreground min-w-[260px]">
                                {(matrixData?.availableCountries && matrixData.availableCountries.length > 0) ||
                                isRowLiftMatrix ||
                                isRowFireMatrix ? (
                                  <div className="font-semibold text-[13px] leading-snug text-foreground">
                                    {row.fullTowerName || row.towerModel}
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-1.5">
                                      {hasKitBreakdown && (
                                        isKitExpanded ? (
                                          <ChevronDown className="w-3.5 h-3.5 text-primary shrink-0" />
                                        ) : (
                                          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                        )
                                      )}
                                      <div className="font-semibold text-[13px] leading-snug text-foreground">
                                        {row.fullTowerName || row.towerModel}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-1 pl-0.5 flex-wrap">
                                      <Badge variant="secondary" className="font-mono text-[11px] py-0 px-1.5 font-medium">
                                        {row.towerModel}
                                      </Badge>
                                      {row.sapCode && row.sapCode !== "-" && (
                                        <Badge variant="outline" className="font-mono text-[10px] py-0 px-1.5 font-medium text-muted-foreground">
                                          SAP: {row.sapCode}
                                        </Badge>
                                      )}
                                      {row.fetType && row.fetType !== row.towerModel && (
                                        <Badge
                                          variant="outline"
                                          className="font-mono text-[10.5px] py-0 px-1.5 font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                                        >
                                          {row.fetType}
                                          {row.fetRegion ? ` · ${row.fetRegion}` : ""}
                                        </Badge>
                                      )}
                                      {row.weightKg && row.weightKg > 0 && (
                                        <Badge variant="outline" className="font-mono text-[10px] py-0 px-1.5 font-normal text-muted-foreground">
                                          {Math.round(row.weightKg).toLocaleString("en-US")} kg
                                        </Badge>
                                      )}
                                      {row.norm && (
                                        <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal">
                                          {row.norm}
                                        </Badge>
                                      )}
                                    </div>
                                    {row.mappedTowers && row.mappedTowers.length > 0 && (
                                      <div className="text-[10px] text-muted-foreground mt-1 pl-0.5 truncate max-w-[320px]" title={row.mappedTowers.join(", ")}>
                                        Towers: <span className="font-mono text-foreground/80">{row.mappedTowers.join(", ")}</span>
                                      </div>
                                    )}
                                  </>
                                )}
                              </td>

                              {/* Dedicated SAP-No. column for multi-country matrices */}
                              {matrixData?.availableCountries && matrixData.availableCountries.length > 0 && (
                                <td className="p-3 text-center border-l font-mono text-[12px] text-foreground whitespace-nowrap">
                                  {row.sapCode && row.sapCode !== "-" ? (
                                    row.sapCode
                                  ) : (
                                    <span className="text-muted-foreground">-</span>
                                  )}
                                </td>
                              )}

                              {/* Dedicated Lead Time column when item-level min/max lead times exist (e.g. IEC 8-10 wks vs UL 16-20 wks) */}
                              {matrixData?.availableCountries &&
                                matrixData.availableCountries.length > 0 &&
                                filteredMatrixRows.some((r) => r.productionTimeMinWeeks != null || r.productionTimeMaxWeeks != null) && (
                                  <td className="p-3 text-center border-l whitespace-nowrap">
                                    {row.productionTimeMinWeeks != null && row.productionTimeMaxWeeks != null ? (
                                      <span
                                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10.5px] font-mono font-semibold border ${
                                          (row.norm || "").toUpperCase().includes("UL")
                                            ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                                            : "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800"
                                        }`}
                                      >
                                        <Clock className="w-2.5 h-2.5 shrink-0" />
                                        {row.productionTimeMinWeeks}–{row.productionTimeMaxWeeks} wks ({(row.norm || "IEC").toUpperCase()})
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground">-</span>
                                    )}
                                  </td>
                                )}

                              {/* Quantity */}
                              {!isTowerLightingCategory(activeCategory) && (
                                <td className="p-3 text-center border-l">
                                  {isTcsNoCage ? (
                                    <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-muted/60 text-muted-foreground">
                                      Not Required
                                    </Badge>
                                  ) : isUsCustomerScope ? (
                                    <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-blue-500/10 text-blue-700 border-blue-500/30">
                                      Customer Scope
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="font-semibold text-xs px-2 py-0.5 bg-background">
                                      {hasKitBreakdown ? `${row.subItems!.length} items` : "1 Set"}
                                    </Badge>
                                  )}
                                </td>
                              )}

                              {/* Dynamic Supplier Material Price Cells */}
                              {isTcsNoCage ? (
                                <td colSpan={matrixData?.suppliers.length || 1} className="p-3 text-center border-l text-[11px] text-muted-foreground italic bg-muted/15">
                                  No anchor cage required for TCS hybrid structures
                                </td>
                              ) : isUsCustomerScope ? (
                                <td colSpan={matrixData?.suppliers.length || 1} className="p-3 text-center border-l text-[11px] text-blue-700 bg-blue-500/5 font-medium">
                                  Customer Scope (US foundation)
                                </td>
                              ) : isRowFireMatrix ? (
                                matrixData?.suppliers.map((sup) => {
                                  const colKey = sup.key || sup.name;
                                  const q = row.quotes[colKey] || row.quotes[sup.name];
                                  const fp = q?.fireSystemPrices ?? null;
                                  const calc = computeFireSystemConfiguredPrice(fp, fireSystemSelection);
                                  return (
                                    <td key={colKey} className="p-3 text-center border-l">
                                      {calc.available && calc.totalEur !== null ? (
                                        <div className="space-y-1">
                                          <div className="text-sm font-bold font-mono text-foreground">
                                            {calc.totalEur.toLocaleString("en-US", {
                                              minimumFractionDigits: 2,
                                              maximumFractionDigits: 2,
                                            })}{" "}
                                            €
                                          </div>
                                          {calc.breakdown.length > 0 && (
                                            <div className="space-y-0.5 text-[10px] font-mono text-muted-foreground">
                                              {calc.breakdown.map((b) => (
                                                <div key={b.code}>
                                                  {b.code}: {b.priceEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                                                  {b.sapNo ? ` · SAP ${b.sapNo}` : ""}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-muted-foreground/70 italic text-[11px]">
                                          — Not Offered —
                                        </span>
                                      )}
                                    </td>
                                  );
                                })
                              ) : isRowLiftMatrix ? (
                                matrixData?.suppliers.map((sup) => {
                                  const colKey = sup.key || sup.name;
                                  const calc = liftCalcByCol.get(colKey);
                                  const isLowestLift =
                                    Boolean(calc?.isOffered) &&
                                    minLiftConfigured < Infinity &&
                                    Math.abs((calc?.totalPrice || 0) - minLiftConfigured) < 0.005;
                                  const missingShortLabels =
                                    calc && calc.missingAddons.length > 0
                                      ? SERVICE_LIFT_ADDONS.filter((a) => calc.missingAddons.includes(a.key)).map(
                                          (a) => a.shortLabel
                                        )
                                      : [];

                                  return (
                                    <td
                                      key={colKey}
                                      className={`p-3 text-center border-l ${
                                        isLowestLift
                                          ? "bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300"
                                          : ""
                                      }`}
                                    >
                                      {calc && calc.isOffered && calc.basePrice !== null ? (
                                        <div className="space-y-0.5">
                                          <div className="text-sm font-bold flex items-center justify-center gap-1 font-mono">
                                            {calc.totalPrice.toLocaleString("en-US", {
                                              minimumFractionDigits: 2,
                                              maximumFractionDigits: 2,
                                            })}{" "}
                                            €
                                          </div>
                                          {serviceLiftAddons.length > 0 && (
                                            <div className="text-[10px] font-mono text-muted-foreground leading-tight">
                                              Base:{" "}
                                              {calc.basePrice.toLocaleString("en-US", {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                              })}
                                              € + Opt:{" "}
                                              {calc.addonsTotal.toLocaleString("en-US", {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                              })}
                                              €
                                            </div>
                                          )}
                                          {missingShortLabels.length > 0 && (
                                            <div className="text-[9.5px] font-medium text-amber-600 dark:text-amber-400">
                                              {missingShortLabels.join(", ")}: N/A
                                            </div>
                                          )}
                                          {isLowestLift && liftOfferedCount > 1 && (
                                            <div className="mt-0.5">
                                              <span className="inline-block text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded-full">
                                                Best Offer
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-muted-foreground/70 italic text-[11px]">
                                          — Not Offered —
                                        </span>
                                      )}
                                    </td>
                                  );
                                })
                              ) : (
                                (() => {
                                  const isLightingRow = isTowerLightingCategory(activeCategory);
                                  let minLightingPrice = Infinity;
                                  let lightingOfferedCount = 0;
                                  const lightingCalcByCol = new Map<
                                    string,
                                    ReturnType<typeof computeTowerLightingConfiguredPrice>
                                  >();

                                  if (isLightingRow && matrixData?.suppliers) {
                                    for (const sup of matrixData.suppliers) {
                                      const colKey = sup.key || sup.name;
                                      const q = row.quotes[colKey] || row.quotes[sup.name];
                                      if (q?.lightingPrices) {
                                        const calc = computeTowerLightingConfiguredPrice(
                                          q.lightingPrices,
                                          {
                                            volumeTier: lightingVolumeTier,
                                            destinationKey: lightingDestinationKey,
                                          }
                                        );
                                        lightingCalcByCol.set(colKey, calc);
                                        if (calc.available && calc.priceEur !== null && calc.priceEur > 0) {
                                          lightingOfferedCount++;
                                          if (calc.priceEur < minLightingPrice) {
                                            minLightingPrice = calc.priceEur;
                                          }
                                        }
                                      } else if (q && q.landedDap > 0) {
                                        lightingOfferedCount++;
                                        if (q.landedDap < minLightingPrice) {
                                          minLightingPrice = q.landedDap;
                                        }
                                      }
                                    }
                                  }

                                  return matrixData?.suppliers.map((sup) => {
                                    const colKey = sup.key || sup.name;
                                    const quote = row.quotes[colKey] || row.quotes[sup.name];

                                    if (isLightingRow && quote?.lightingPrices) {
                                      const lightingCalc = lightingCalcByCol.get(colKey);
                                      const isLowestLighting =
                                        Boolean(lightingCalc?.available && lightingCalc.priceEur !== null) &&
                                        lightingOfferedCount > 1 &&
                                        minLightingPrice < Infinity &&
                                        Math.abs((lightingCalc?.priceEur || 0) - minLightingPrice) < 0.005;

                                      return (
                                        <td
                                          key={colKey}
                                          className={`p-3 text-center border-l ${
                                            isLowestLighting
                                              ? "bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300"
                                              : ""
                                          }`}
                                        >
                                          {lightingCalc?.available && lightingCalc.priceEur !== null ? (
                                            <div className="space-y-0.5">
                                              <div className="text-sm font-bold font-mono">
                                                {lightingCalc.priceEur.toLocaleString("en-US", {
                                                  minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2,
                                                })}{" "}
                                                €
                                              </div>
                                              {isLowestLighting && (
                                                <div className="mt-0.5">
                                                  <span className="inline-block text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded-full">
                                                    Best Offer
                                                  </span>
                                                </div>
                                              )}
                                            </div>
                                          ) : (
                                            <span className="text-muted-foreground/70 italic text-[11px]">
                                              — Not Offered —
                                            </span>
                                          )}
                                        </td>
                                      );
                                    }

                                    const isBestLegacy = isLightingRow
                                      ? Boolean(
                                          quote &&
                                            quote.landedDap > 0 &&
                                            lightingOfferedCount > 1 &&
                                            minLightingPrice < Infinity &&
                                            Math.abs(quote.landedDap - minLightingPrice) < 0.005
                                        )
                                      : Boolean(quote?.isLowest);

                                    return (
                                      <td
                                        key={colKey}
                                        className={`p-3 text-center border-l ${isBestLegacy
                                          ? "bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300"
                                          : ""
                                          }`}
                                      >
                                        {quote ? (
                                          <div className="space-y-0.5">
                                            <div className="text-sm font-bold flex items-center justify-center gap-1">
                                              {quote.landedDap.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                                            </div>
                                            {quote.multiCurrency && quote.bestCurrency && (
                                              <div className="space-y-0.5">
                                                <span className="inline-block text-[9.5px] font-mono font-bold px-1.5 py-0 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                                  Best: {quote.bestCurrency}
                                                </span>
                                                <div className="text-[9.5px] font-mono text-muted-foreground leading-tight">
                                                  €{Math.round(quote.multiCurrency.eur).toLocaleString("en-US")} · ${Math.round(quote.multiCurrency.usd).toLocaleString("en-US")} · ¥{Math.round(quote.multiCurrency.cny).toLocaleString("en-US")}
                                                </div>
                                              </div>
                                            )}
                                            {quote.deltaYoYPercent !== null && quote.deltaYoYPercent !== undefined && (
                                              <div className="text-[9.5px] font-mono text-muted-foreground">
                                                vs 2026: {quote.deltaYoYPercent > 0 ? "+" : ""}{quote.deltaYoYPercent}%
                                              </div>
                                            )}
                                            {isBestLegacy && (
                                              <div className="mt-0.5">
                                                <span className="inline-block text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded-full">
                                                  Best Offer
                                                </span>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="text-muted-foreground font-medium">-</span>
                                        )}
                                      </td>
                                    );
                                  });
                                })()
                              )}
                            </tr>

                            {/* Expandable Kit Breakdown (e.g. Anchor Cage 6-piece FET BOM) */}
                            {hasKitBreakdown && isKitExpanded && (
                              <tr className="bg-muted/20">
                                <td colSpan={(matrixData?.suppliers.length || 0) + 2} className="p-0">
                                  <div className="px-6 py-2.5 bg-muted/25 border-t border-b border-border/60">
                                    <table className="w-full text-[11px] border-collapse">
                                      <thead>
                                        <tr className="text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border/60">
                                          <th className="py-1.5 pr-3 text-left font-semibold">Component Description</th>
                                          <th className="py-1.5 px-2 text-left font-semibold">SAP Ref.</th>
                                          <th className="py-1.5 px-2 text-left font-semibold">Part-Nr</th>
                                          <th className="py-1.5 px-2 text-center font-semibold">Qty</th>
                                          {matrixData?.suppliers.map((sup) => (
                                            <th key={sup.key || sup.name} className="py-1.5 px-2 text-right font-semibold">
                                              {sup.name}
                                            </th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-border/40">
                                        {row.subItems!.map((sub, sIdx) => (
                                          <tr key={sIdx} className="hover:bg-background/50">
                                            <td className="py-1.5 pr-3 font-medium text-foreground">{sub.componentName}</td>
                                            <td className="py-1.5 px-2 font-mono text-muted-foreground">{sub.sapCode}</td>
                                            <td className="py-1.5 px-2 font-mono text-muted-foreground text-[10px]">{sub.nxDoc}</td>
                                            <td className="py-1.5 px-2 text-center font-mono font-semibold text-foreground">{sub.quantity}</td>
                                            {matrixData?.suppliers.map((sup) => {
                                              const colKey = sup.key || sup.name;
                                              const sq = sub.quotes[colKey] || sub.quotes[sup.name];
                                              return (
                                                <td key={colKey} className="py-1.5 px-2 text-right font-mono">
                                                  {sq ? (
                                                    <div>
                                                      <span className="font-semibold text-foreground">
                                                        {sq.lineTotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                                                      </span>
                                                      <span className="text-[9.5px] text-muted-foreground ml-1">
                                                        ({sq.unitPrice.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/u)
                                                      </span>
                                                    </div>
                                                  ) : (
                                                    <span className="text-muted-foreground">-</span>
                                                  )}
                                                </td>
                                              );
                                            })}
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* ============================================================== */}
        {/* VIEW 2: LOGISTICS AGREEMENTS (TIERED FREIGHT BY QUANTITY)      */}
        {/* ============================================================== */}
        <TabsContent value="logistics" className="space-y-4">
          {/* Top Bar for Logistics (Option 1: Regional Filter + Project Simulator + Display Toggle) */}
          <Card className="overflow-hidden bg-card border-border shadow-xs">
            {/* Row 1: Search, Region/Country filters, View Switcher, Import */}
            <div className="p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                {/* Search */}
                <div className="relative w-56">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Search TM, city or country..."
                    value={logisticsSearch}
                    onChange={(e) => setLogisticsSearch(e.target.value)}
                    className="pl-8 text-xs h-8 bg-background"
                  />
                  {logisticsSearch && (
                    <button
                      type="button"
                      onClick={() => setLogisticsSearch("")}
                      className="absolute right-2.5 top-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Region Pills */}
                {logisticsRegionStats.length > 1 && (
                  <div className="flex items-center gap-1 bg-muted/60 p-0.5 rounded-lg border border-border/80">
                    <button
                      type="button"
                      onClick={() => {
                        setLogisticsRegionFilter("ALL");
                        setLogisticsCountryFilter("ALL");
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                        effectiveLogisticsRegionFilter === "ALL"
                          ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      All ({logisticsDestinations.length})
                    </button>
                    {logisticsRegionStats.map(({ region, count }) => {
                      const active = effectiveLogisticsRegionFilter === region;
                      return (
                        <button
                          key={region}
                          type="button"
                          onClick={() => {
                            setLogisticsRegionFilter(region);
                            setLogisticsCountryFilter("ALL");
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                            active
                              ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted"
                          }`}
                        >
                          {region} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Country Dropdown (when > 1 country in selected region) */}
                {logisticsAvailableCountries.length > 1 && (
                  <Select
                    value={effectiveLogisticsCountryFilter}
                    onValueChange={(val) => setLogisticsCountryFilter(val)}
                  >
                    <SelectTrigger className="h-8 w-[155px] text-xs bg-background">
                      <SelectValue placeholder="All countries" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL" className="text-xs">
                        All countries
                      </SelectItem>
                      {logisticsAvailableCountries.map((country) => (
                        <SelectItem key={country} value={country} className="text-xs">
                          {country}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* View Switcher & Import */}
              <div className="flex items-center gap-2 flex-wrap justify-between xl:justify-end">
                <div className="flex items-center gap-1 bg-muted/60 p-0.5 rounded-lg border border-border/80">
                  <button
                    type="button"
                    onClick={() => setLogisticsViewMode("matrix")}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                      logisticsViewMode === "matrix"
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Regional Matrix</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogisticsViewMode("cards")}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                      logisticsViewMode === "cards"
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Supplier Cards</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogisticsViewMode("registry")}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                      logisticsViewMode === "registry"
                        ? "bg-background text-foreground shadow-xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <ListFilter className="w-3.5 h-3.5" />
                    <span>All Routes ({relevantLogisticsContracts.length})</span>
                  </button>
                </div>

                {/* Action Button: Import Logistics Excel */}
                <Button
                  variant="default"
                  size="sm"
                  className="h-8 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs"
                  onClick={() => {
                    setLogisticsImportSelectedSupplierId("");
                    setLogisticsSupplierValidationStatus({ status: "idle", message: "" });
                    setLogisticsImportPreviewAgreements([]);
                    setLogisticsImportFileName("");
                    setLogisticsDiffSummary(null);
                    setIsLogisticsDiffConfirmed(false);
                    setIsLogisticsImportModalOpen(true);
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Excel
                </Button>
              </div>
            </div>

            {/* Row 2: Project Volume Simulator */}
            {relevantLogisticsContracts.length > 0 && (
              <div className="px-3.5 py-2.5 bg-primary/[0.04] border-t border-border/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[11px] font-semibold text-primary flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5" /> Project Size:
                  </span>
                  <div className="flex items-center gap-1 bg-background p-0.5 rounded-lg border border-border/80">
                    {logisticsVolumePresets.map((opt) => {
                      const isSelected = logisticsSelectedQty === opt.qty;
                      return (
                        <button
                          key={opt.qty}
                          type="button"
                          onClick={() => setLogisticsSelectedQty(opt.qty)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                            isSelected
                              ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-background px-2 py-0.5 rounded-md border border-border/80">
                    <span className="text-[10px]">Towers:</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={logisticsSelectedQty}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        if (!isNaN(v) && v >= 1) setLogisticsSelectedQty(v);
                      }}
                      className="w-12 h-6 text-xs font-mono font-bold text-center bg-muted/40 border border-border/80 rounded text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  {fineGrainedMaxTruckQty !== null && logisticsSelectedQty > fineGrainedMaxTruckQty && (
                    <span className="text-[11px] text-primary font-medium bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                      {fineGrainedMaxTruckQty}+ rule active: {fineGrainedMaxTruckQty}-set unit rate applied per tower
                    </span>
                  )}
                </div>

                {logisticsViewMode === "matrix" && (
                  <div className="flex items-center gap-3 flex-wrap">
                    {hasTsOnlyPackagingRoutes && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-muted-foreground">Tower Type:</span>
                        <div className="flex items-center gap-0.5 bg-background p-0.5 rounded-lg border border-border/80">
                          {(["TS", "TCS"] as const).map((tType) => {
                            const active = logisticsTowerType === tType;
                            return (
                              <button
                                key={tType}
                                type="button"
                                onClick={() => setLogisticsTowerType(tType)}
                                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
                                  active
                                    ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                }`}
                              >
                                {tType}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {hasUsdLogisticsRoutes && (
                      <div className="flex items-center gap-1.5 bg-background px-2 py-0.5 rounded-lg border border-border/80">
                        <span className="text-[11px] font-semibold text-primary">FX (1 EUR =</span>
                        <input
                          type="number"
                          step="0.0001"
                          min="0.01"
                          placeholder="Not set"
                          value={logisticsUsdFxInput}
                          onChange={(e) => setLogisticsUsdFxInput(e.target.value)}
                          className="w-16 h-6 text-xs font-mono font-bold text-center bg-muted/40 border border-border/80 rounded text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                        />
                        <span className="text-[11px] font-semibold text-muted-foreground">USD)</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isSavingLogisticsFx}
                          onClick={() => void handleSaveLogisticsUsdFx()}
                          className="h-6 px-2 text-[11px] font-semibold cursor-pointer"
                        >
                          {isSavingLogisticsFx ? "..." : "Save FX"}
                        </Button>
                      </div>
                    )}

                    <span className="text-[11px] text-muted-foreground font-medium">
                      {filteredLogisticsDestinationEntries.length} route
                      {filteredLogisticsDestinationEntries.length === 1 ? "" : "s"}
                    </span>
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Logistics Agreements Content */}
          {relevantLogisticsContracts.length === 0 ? (
            <Card className="p-8 border-dashed border-2 text-center bg-card/40 my-2">
              <div className="max-w-md mx-auto space-y-3">
                <div className="w-10 h-10 rounded-full bg-muted/60 text-muted-foreground flex items-center justify-center mx-auto text-lg font-bold">
                  -
                </div>
                <h3 className="text-sm font-bold text-foreground">
                  No logistics agreements recorded for {activeCategory}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Logistics agreements allow consolidating orders across projects to reduce shipping freight by volume tiers.
                </p>
                <div className="pt-2">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => {
                      setLogisticsImportSelectedSupplierId("");
                      setLogisticsSupplierValidationStatus({ status: "idle", message: "" });
                      setLogisticsImportPreviewAgreements([]);
                      setLogisticsImportFileName("");
                      setLogisticsDiffSummary(null);
                      setIsLogisticsDiffConfirmed(false);
                      setIsLogisticsImportModalOpen(true);
                    }}
                    className="gap-1.5 text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Excel (.xlsx)
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {/* VIEW 1: COMPACT FLAT COMPARISON TABLE (ALTERNATIVE 2 — DEFAULT) */}
              {logisticsViewMode === "matrix" && (
                <Card className="overflow-hidden border-border shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-primary/[0.06] sticky top-0 z-10 border-b border-border">
                        <tr>
                          <th
                            rowSpan={hasLogisticsPackagingColumn ? 2 : 1}
                            className="px-3 py-2.5 font-semibold text-primary uppercase tracking-wider text-[11px] w-[115px] align-middle"
                          >
                            Region
                          </th>
                          <th
                            rowSpan={hasLogisticsPackagingColumn ? 2 : 1}
                            className="px-3 py-2.5 font-semibold text-foreground border-l border-border min-w-[190px] align-middle"
                          >
                            Tower Manufacturer
                          </th>
                          <th
                            rowSpan={hasLogisticsPackagingColumn ? 2 : 1}
                            className="px-3 py-2.5 font-semibold text-foreground border-l border-border min-w-[180px] align-middle"
                          >
                            Location
                          </th>
                          {hasLogisticsScopeColumn && (
                            <th
                              rowSpan={hasLogisticsPackagingColumn ? 2 : 1}
                              className="px-3 py-2.5 font-semibold text-foreground border-l border-border min-w-[175px] align-middle"
                            >
                              Scope / Type
                            </th>
                          )}

                          {/* Supplier columns: grouped 2-column header (Packaging + Logistics Cost) only for suppliers with packaging */}
                          {logisticsSuppliers.map((sup) =>
                            sup.hasPackaging ? (
                              <th
                                key={sup.name}
                                colSpan={2}
                                className="px-3 py-2 font-semibold text-center border-l-2 border-primary/25 border-b border-border bg-primary/[0.08]"
                              >
                                <div className="flex flex-col items-center gap-0.5">
                                  <span
                                    className="font-bold text-foreground text-xs truncate max-w-[260px]"
                                    title={sup.name}
                                  >
                                    {sup.name}
                                  </span>
                                  <span className="text-[10px] font-normal text-muted-foreground">
                                    <strong className="font-mono text-primary uppercase">
                                      {sup.incoterms.join(" / ")}
                                    </strong>{" "}
                                    · €/tower
                                  </span>
                                </div>
                              </th>
                            ) : (
                              <th
                                key={sup.name}
                                rowSpan={hasLogisticsPackagingColumn ? 2 : 1}
                                className="px-3 py-2.5 font-semibold text-right border-l border-border min-w-[170px] align-middle"
                              >
                                <div className="flex flex-col items-end gap-0.5">
                                  <span
                                    className="font-bold text-foreground text-xs truncate max-w-[160px]"
                                    title={sup.name}
                                  >
                                    {sup.name}
                                  </span>
                                  <span className="text-[10px] font-normal text-muted-foreground">
                                    <strong className="font-mono text-primary uppercase">
                                      {sup.incoterms.join(" / ")}
                                    </strong>{" "}
                                    · €/tower
                                  </span>
                                </div>
                              </th>
                            )
                          )}
                        </tr>
                        {hasLogisticsPackagingColumn && (
                          <tr>
                            {logisticsSuppliers
                              .filter((sup) => sup.hasPackaging)
                              .map((sup) => (
                                <Fragment key={`${sup.name}-sub`}>
                                  <th className="px-3 py-1.5 font-semibold text-right border-l-2 border-primary/25 bg-primary/[0.04] min-w-[135px]">
                                    <div className="flex flex-col items-end gap-0.5">
                                      <span className="text-[11px] text-foreground">Packaging</span>
                                      <span className="text-[9px] font-normal text-muted-foreground">
                                        APAC Sea Freight
                                      </span>
                                    </div>
                                  </th>
                                  <th className="px-3 py-1.5 font-semibold text-right border-l border-border bg-primary/[0.04] min-w-[165px]">
                                    <div className="flex flex-col items-end gap-0.5">
                                      <span className="text-[11px] text-foreground">Logistics Cost</span>
                                      <span className="text-[9px] font-normal text-muted-foreground">
                                        Total / tower (incl. pkg)
                                      </span>
                                    </div>
                                  </th>
                                </Fragment>
                              ))}
                          </tr>
                        )}
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredLogisticsDestinationEntries.length === 0 ? (
                          <tr>
                            <td
                              colSpan={
                                logisticsSuppliers.reduce(
                                  (acc, s) => acc + (s.hasPackaging ? 2 : 1),
                                  0
                                ) +
                                3 +
                                (hasLogisticsScopeColumn ? 1 : 0)
                              }
                              className="p-10 text-center text-muted-foreground"
                            >
                              <p className="text-sm font-semibold text-foreground">
                                No matching destinations found
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                Try resetting search or region filters.
                              </p>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-xs mt-3 cursor-pointer"
                                onClick={() => {
                                  setLogisticsSearch("");
                                  setLogisticsRegionFilter("ALL");
                                  setLogisticsCountryFilter("ALL");
                                }}
                              >
                                Reset Filters
                              </Button>
                            </td>
                          </tr>
                        ) : (
                          filteredLogisticsDestinationEntries.map((entry) => {
                            const { destName, country, region, contracts: contractsForDest } = entry;
                            const { manufacturer, location } = splitDestinationLabel(
                              destName,
                              country
                            );
                            const scopeLabels = Array.from(
                              new Set(
                                contractsForDest
                                  .map((c) => extractLogisticsVariantLabel(c))
                                  .filter((v): v is string => Boolean(v))
                              )
                            );

                            const supplierOffers = logisticsSuppliers.map((sup) => {
                              const contract = contractsForDest.find(
                                (c) => c.supplierName === sup.name
                              );
                              if (!contract) {
                                return { sup, contract: null, sim: null };
                              }
                              const sim = simulateLogisticsContractCost(
                                contract,
                                logisticsSelectedQty,
                                {
                                  towerType: logisticsTowerType,
                                  usdToEurRate: savedLogisticsUsdEur,
                                }
                              );
                              return { sup, contract, sim };
                            });

                            const validUnitCosts = supplierOffers
                              .filter((o) => o.sim && o.sim.unitCostEur !== null)
                              .map((o) => o.sim!.unitCostEur as number);

                            const minCost =
                              validUnitCosts.length > 0 ? Math.min(...validUnitCosts) : null;
                            const hasMultipleOffers = validUnitCosts.length > 1;

                            return (
                              <tr
                                key={destName}
                                className="even:bg-muted/20 hover:bg-primary/[0.04] transition-colors"
                              >
                                {/* Column 1: Region */}
                                <td className="px-3 py-2 align-middle">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary">
                                    {region}
                                  </span>
                                </td>

                                {/* Column 2: Tower Manufacturer */}
                                <td className="px-3 py-2 align-middle border-l border-border font-semibold text-foreground text-xs">
                                  {manufacturer}
                                </td>

                                {/* Column 3: Location */}
                                <td className="px-3 py-2 align-middle border-l border-border text-xs text-muted-foreground">
                                  {location}
                                </td>

                                {/* Column 4 (conditional): Scope / Type */}
                                {hasLogisticsScopeColumn && (
                                  <td className="px-3 py-2 align-middle border-l border-border text-xs">
                                    {scopeLabels.length > 0 ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-muted/70 text-foreground border border-border/70">
                                        {scopeLabels.join(" · ")}
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground/50">—</span>
                                    )}
                                  </td>
                                )}

                                {/* Supplier Cells (optional supplier-specific Packaging sub-column + Logistics Cost cell) */}
                                {supplierOffers.map(({ sup, contract, sim }) => {
                                  const supTsPkgEur = contract
                                    ? parseTsOnlyPackagingEur(contract.notes)
                                    : 0;
                                  const supUsdPkg = contract
                                    ? parseFixedPackagingUsd(contract.notes)
                                    : 0;

                                  const packagingCell = sup.hasPackaging ? (
                                    <td className="px-3 py-2 text-right align-middle border-l-2 border-primary/25 text-xs">
                                      {supUsdPkg > 0 ? (
                                        <div className="inline-flex items-center justify-end gap-1.5">
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                                            IPPC
                                          </span>
                                          <span className="font-mono font-medium text-foreground">
                                            ${supUsdPkg.toLocaleString("en-US", {
                                              minimumFractionDigits: 2,
                                              maximumFractionDigits: 2,
                                            })}
                                          </span>
                                        </div>
                                      ) : supTsPkgEur > 0 ? (
                                        logisticsTowerType === "TS" ? (
                                          <div className="inline-flex items-center justify-end gap-1.5">
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-primary/10 text-primary">
                                              TS
                                            </span>
                                            <span className="font-mono font-medium text-foreground">
                                              {supTsPkgEur.toLocaleString("en-US", {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                              })}{" "}
                                              €
                                            </span>
                                          </div>
                                        ) : (
                                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                                            Exempt (TCS)
                                          </span>
                                        )
                                      ) : (
                                        <span className="text-muted-foreground/45 font-mono">—</span>
                                      )}
                                    </td>
                                  ) : null;

                                  if (!contract || !sim) {
                                    return (
                                      <Fragment key={sup.name}>
                                        {packagingCell}
                                        <td className="px-3 py-2 text-right border-l border-border text-muted-foreground/45 font-mono text-xs">
                                          —
                                        </td>
                                      </Fragment>
                                    );
                                  }

                                  if (sim.requiresManualQuote) {
                                    return (
                                      <Fragment key={sup.name}>
                                        {packagingCell}
                                        <td className="px-3 py-2 text-right border-l border-border align-middle bg-amber-500/[0.06]">
                                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                                            Manual quote (&lt; {sim.minQtyRequired} lifts)
                                          </span>
                                        </td>
                                      </Fragment>
                                    );
                                  }

                                  if (sim.unitCostEur === null && sim.unitCostNative === null) {
                                    return (
                                      <Fragment key={sup.name}>
                                        {packagingCell}
                                        <td className="px-3 py-2 text-right border-l border-border text-muted-foreground/45 font-mono text-xs">
                                          —
                                        </td>
                                      </Fragment>
                                    );
                                  }

                                  const isBest =
                                    minCost !== null &&
                                    sim.unitCostEur !== null &&
                                    Math.abs(sim.unitCostEur - minCost) < 0.01;
                                  const showIncotermTag =
                                    sup.incoterms.length > 1 && Boolean(contract.incoterm);

                                  return (
                                    <Fragment key={sup.name}>
                                      {packagingCell}
                                      <td
                                        className={`px-3 py-2 text-right border-l border-border align-middle ${
                                          sim.isZeroCostIncluded
                                            ? "bg-emerald-500/[0.06]"
                                            : isBest && hasMultipleOffers
                                              ? "bg-emerald-500/10 dark:bg-emerald-950/25"
                                              : ""
                                        }`}
                                      >
                                        {sim.isZeroCostIncluded ? (
                                          <div className="inline-flex items-center justify-end gap-1.5">
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                              Included
                                            </span>
                                            <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">
                                              0.00 €
                                            </span>
                                          </div>
                                        ) : sim.nativeCurrency === "USD" && sim.needsFxRate && sim.unitCostNative !== null ? (
                                          <div className="inline-flex items-center justify-end gap-1.5">
                                            {showIncotermTag && (
                                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold uppercase bg-muted text-muted-foreground border border-border/70">
                                                {contract.incoterm}
                                              </span>
                                            )}
                                            <span className="font-mono font-semibold text-xs text-foreground">
                                              ${sim.unitCostNative.toLocaleString("en-US", {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                              })}{" "}
                                              USD
                                            </span>
                                          </div>
                                        ) : (
                                          <div className="inline-flex items-center justify-end gap-1.5">
                                            {showIncotermTag && (
                                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold uppercase bg-muted text-muted-foreground border border-border/70">
                                                {contract.incoterm}
                                              </span>
                                            )}
                                            {isBest && hasMultipleOffers && (
                                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-600 text-white">
                                                Best
                                              </span>
                                            )}
                                            {sim.nativeCurrency === "USD" && sim.unitCostNative !== null && (
                                              <span className="font-mono text-[10px] text-muted-foreground">
                                                (${sim.unitCostNative.toLocaleString("en-US", {
                                                  minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2,
                                                })})
                                              </span>
                                            )}
                                            <span
                                              className={`font-mono font-semibold text-xs ${
                                                isBest && hasMultipleOffers
                                                  ? "text-emerald-700 dark:text-emerald-400 font-bold"
                                                  : "text-foreground"
                                              }`}
                                            >
                                              {(sim.unitCostEur ?? 0).toLocaleString("en-US", {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                              })}{" "}
                                              €
                                            </span>
                                          </div>
                                        )}
                                      </td>
                                    </Fragment>
                                  );
                                })}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}

              {/* VIEW 2: DYNAMIC 2D MATRIX CARDS PER SUPPLIER */}
              {logisticsViewMode === "cards" && (
                <div className="space-y-4">
                  {Array.from(contractsBySupplier.entries()).map(([supName, supContracts]) => {
                    const firstContract = supContracts[0];
                    const destColumns = supContracts.map((c) => ({
                      id: c.id,
                      name: c.destinationName,
                      tag: normalizeDestinationName(c.destinationName),
                      country: normalizeDestinationName(c.destinationCountry) || normalizeDestinationName(c.destinationName),
                      contract: c,
                    }));

                    // Distinct tiers sorted by minQuantity
                    const tierMap = new Map<string, { min: number; max: number | null; label: string }>();
                    supContracts.forEach((c) => {
                      (c.tiers || []).forEach((t) => {
                        const key = `${t.minQuantity}-${t.maxQuantity ?? "plus"}`;
                        if (!tierMap.has(key)) {
                          tierMap.set(key, {
                            min: t.minQuantity,
                            max: t.maxQuantity,
                            label: t.maxQuantity ? `${t.minQuantity}–${t.maxQuantity} sets` : `${t.minQuantity}+ sets`,
                          });
                        }
                      });
                    });
                    const sortedTiers = Array.from(tierMap.values()).sort((a, b) => a.min - b.min);

                    return (
                      <Card key={supName} className="p-4 bg-card border-border shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2.5 border-b border-border/60">
                          <div className="flex items-center gap-2">
                            <Truck className="w-4 h-4 text-primary" />
                            <span className="font-bold text-sm text-foreground">{supName}</span>
                            <Badge
                              variant="outline"
                              className="font-mono text-[9px] uppercase border-blue-500/30 text-blue-700 dark:text-blue-400 bg-blue-500/10"
                            >
                              {firstContract?.incoterm || "DAP"}
                            </Badge>
                            <span className="text-[11px] text-muted-foreground">
                              Origin: <strong className="text-foreground">{firstContract?.originCountry || "EU"}</strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-muted/60 border text-[10px] font-medium">
                              Logistics costs per tower
                            </span>
                            {firstContract?.notes?.includes("8.18") && (
                              <span className="text-[10px] font-mono text-muted-foreground">
                                (1 EUR = 8.18 RMB)
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead>
                              <tr className="bg-muted/50 border-b border-border">
                                <th className="p-2.5 font-semibold text-muted-foreground min-w-[130px]">
                                  Quantity Tier
                                </th>
                                {destColumns.map((col) => (
                                  <th key={col.id} className="p-2.5 font-semibold text-center border-l min-w-[120px]">
                                    <div className="font-bold text-foreground text-xs">{col.tag}</div>
                                    <div className="text-[10px] text-muted-foreground font-normal truncate max-w-[100px] mx-auto" title={col.name}>
                                      {col.contract.incoterm || "DAP"}
                                    </div>
                                    <div className="mt-1 flex justify-center">
                                      {renderTransitTimeEditor(col.id, col.contract.transitTimeWeeks)}
                                    </div>
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {sortedTiers.map((tier, tIdx) => {
                                const isMaxTier = tIdx === sortedTiers.length - 1;
                                return (
                                  <tr
                                    key={tier.label}
                                    className={`hover:bg-muted/20 transition-colors ${isMaxTier ? "bg-emerald-500/5 font-semibold" : ""
                                      }`}
                                  >
                                    <td className="p-2.5 font-medium text-foreground">
                                      <span className="inline-block px-2 py-0.5 rounded bg-muted text-[11px] font-mono font-medium">
                                        {tier.label}
                                      </span>
                                    </td>
                                    {destColumns.map((col) => {
                                      const matchingTier = (col.contract.tiers || []).find(
                                        (t) => t.minQuantity === tier.min && t.maxQuantity === tier.max
                                      );
                                      const cost = matchingTier ? matchingTier.costPerSet : null;
                                      return (
                                        <td key={col.id} className="p-2.5 text-center border-l font-mono">
                                          {cost !== null ? (
                                            <div
                                              className={
                                                isMaxTier
                                                  ? "text-emerald-700 dark:text-emerald-300 font-bold"
                                                  : "text-foreground"
                                              }
                                            >
                                              {cost.toLocaleString("en-US", {
                                                minimumFractionDigits: 2,
                                                maximumFractionDigits: 2,
                                              })}{" "}
                                              €
                                            </div>
                                          ) : (
                                            <span className="text-muted-foreground">-</span>
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}

              {/* VIEW 3: ALL ROUTES REGISTRY TABLE */}
              {logisticsViewMode === "registry" && (
                <Card className="overflow-hidden border-border">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                        <tr>
                          <th className="p-3 font-semibold text-muted-foreground">Contract ID & Provider</th>
                          <th className="p-3 font-semibold text-muted-foreground">Supplier</th>
                          <th className="p-3 font-semibold text-muted-foreground">Incoterm</th>
                          <th className="p-3 font-semibold text-muted-foreground">Destination & Routing</th>
                          <th className="p-3 font-semibold text-muted-foreground text-center">Transit Time</th>
                          <th className="p-3 font-semibold text-muted-foreground">Volume Discount Tiers (€/Set)</th>
                          <th className="p-3 font-semibold text-muted-foreground text-center">Status</th>
                          <th className="p-3 font-semibold text-muted-foreground text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {relevantLogisticsContracts.map((c: InternalsLogisticsContract) => {
                          const isDirect = c.deliveryDestinationType === "direct_to_site";
                          return (
                            <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                              <td className="p-3">
                                <div className="font-mono font-bold text-foreground">{c.id}</div>
                                <div className="text-[11px] text-muted-foreground">{c.logisticsProvider || "-"}</div>
                              </td>
                              <td className="p-3 font-semibold text-foreground">
                                {c.supplierName || "-"}
                              </td>
                              <td className="p-3">
                                <Badge variant="outline" className="font-mono text-[10px]">
                                  {c.incoterm || "-"}
                                </Badge>
                              </td>
                              <td className="p-3">
                                <div className="font-medium text-foreground">
                                  {normalizeDestinationName(c.destinationName) || "-"}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  {isDirect ? "Direct to Site" : "To Tower Manufacturer"}
                                  {c.originCountry && ` · ${c.originCountry} → ${c.destinationCountry || "EU"}`}
                                </div>
                              </td>
                              <td className="p-3 text-center">
                                {renderTransitTimeEditor(c.id, c.transitTimeWeeks)}
                              </td>
                              <td className="p-3">
                                {c.tiers && c.tiers.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5 items-center">
                                    {c.tiers.map((t: InternalsLogisticsTier) => {
                                      const label = t.maxQuantity
                                        ? `${t.minQuantity}–${t.maxQuantity} sets`
                                        : `${t.minQuantity}+ sets`;
                                      const cCur = (c.currency || "EUR").toUpperCase();
                                      const cFx = Number(c.exchangeRate) || 1.0;
                                      const isFx = cCur !== "EUR" && cFx > 0 && cFx !== 1.0;
                                      const sym = cCur === "USD" ? "$" : cCur === "RMB" || cCur === "CNY" ? "¥" : "€";
                                      return (
                                        <span
                                          key={t.id || `${t.minQuantity}-${t.maxQuantity}`}
                                          className="px-2 py-0.5 rounded text-[10px] font-mono bg-muted/60 text-foreground border border-border/60"
                                        >
                                          <span className="text-muted-foreground mr-1">{label}:</span>
                                          <span className="font-bold">{t.costPerSet.toLocaleString("en-US")} {sym}</span>
                                          {isFx && <span className="ml-1 text-[9px] text-muted-foreground opacity-75">(@{cFx})</span>}
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${c.status === "active"
                                    ? "bg-emerald-500/10 text-emerald-600"
                                    : "bg-muted text-muted-foreground"
                                    }`}
                                >
                                  {c.status || "-"}
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-600 cursor-pointer"
                                  onClick={async () => {
                                    if (!confirm(`Delete logistics agreement ${c.id}?`)) return;
                                    try {
                                      await deleteInternalsLogisticsContract({ data: { id: c.id } });
                                      toast.success(`Logistics agreement ${c.id} deleted.`);
                                      queryClient.invalidateQueries({ queryKey: ["internals-logistics-contracts"] });
                                    } catch (e: any) {
                                      toast.error(e.message || "Failed to delete");
                                    }
                                  }}
                                >
                                  ✕
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Modal: Bulk Import Excel */}
      <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
        <DialogContent className="sm:max-w-[850px] max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Upload className="w-4 h-4 text-primary" />
              Upload Supplier Offer from Excel (.xlsx)
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Select supplier, upload completed Excel offer and review price differences before confirming.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 flex-1 overflow-y-auto">
            {/* Supplier Select */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold">
                  Supplier <span className="text-destructive">*</span>
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  ({suppliersForActiveCategory.length} registered for {activeCategory})
                </span>
              </div>
              <div className="w-full max-w-sm">
                <Select
                  value={importSelectedSupplierId}
                  onValueChange={(val) => {
                    setImportSelectedSupplierId(val);
                    setImportFileName("");
                    setImportPreviewItems([]);
                    setDiffSummary(null);
                    setIsDiffConfirmed(false);
                    setDiffFilter("all");
                    setSupplierValidationStatus({ status: "idle", message: "" });
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select supplier registered for this component..." />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliersForActiveCategory.length === 0 ? (
                      <div className="p-2 text-xs text-muted-foreground text-center">
                        No suppliers assigned to {activeCategory} in Suppliers database.
                      </div>
                    ) : (
                      suppliersForActiveCategory.map((s) => (
                        <SelectItem key={s.id} value={s.id} className="text-xs">
                          {s.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
              {!importSelectedSupplierId ? (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  Please select the supplier before uploading the Excel file.
                </p>
              ) : (
                <div className="mt-2 flex items-center justify-between bg-muted/40 border border-border/80 rounded-md p-2.5">
                  <div className="text-[11px] text-muted-foreground pr-2">
                    <span className="font-semibold text-foreground">Need the template?</span> Download pre-filled Excel with current prices for{" "}
                    <span className="font-medium text-foreground">
                      {(dbSuppliers || []).find((s) => s.id === importSelectedSupplierId)?.name}
                    </span>.
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadSupplierTemplate}
                    className="h-7 text-xs gap-1.5 px-2.5 shrink-0 cursor-pointer font-medium hover:bg-background shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5 text-primary" />
                    Download Template (.xlsx)
                  </Button>
                </div>
              )}
            </div>

            {/* File Upload Box */}
            <div
              className={`border-2 border-dashed rounded-lg p-6 text-center transition-all ${!importSelectedSupplierId
                ? "border-muted/60 bg-muted/10 opacity-60 cursor-not-allowed"
                : "border-border hover:bg-muted/20 cursor-pointer"
                }`}
              onClick={() => {
                if (!importSelectedSupplierId) {
                  toast.warning("Please select a supplier first before uploading the Excel file.");
                  return;
                }
                fileInputRef.current?.click();
              }}
            >
              <input
                type="file"
                ref={fileInputRef}
                disabled={!importSelectedSupplierId}
                onChange={handleExcelFileSelect}
                accept=".xlsx, .xls, .csv"
                className="hidden"
              />
              <FileSpreadsheet className="w-10 h-10 mx-auto mb-2 text-primary opacity-60" />
              <p className="text-xs font-medium text-foreground">
                {!importSelectedSupplierId
                  ? "Select a supplier above to enable file upload"
                  : importFileName
                    ? importFileName
                    : "Click to select or drag and drop Excel file"}
              </p>
              <p className="text-[11px] text-muted-foreground mt-1">
                Automatically detects format (Tabular or Clamp Matrix)
              </p>
            </div>

            {/* Validation Status Banners */}
            {supplierValidationStatus.status === "mismatch" && (
              <div className="p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Upload Blocked — Supplier Mismatch</span>
                  <p className="mt-0.5 leading-relaxed">{supplierValidationStatus.message}</p>
                </div>
              </div>
            )}

            {supplierValidationStatus.status === "valid" && (
              <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="font-medium">{supplierValidationStatus.message}</span>
              </div>
            )}

            {supplierValidationStatus.status === "unverified" && (
              <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="font-medium">{supplierValidationStatus.message}</span>
              </div>
            )}

            {/* Format Detected Indicator */}
            {importDetectedFormat && (
              <div className="p-3 rounded-lg border bg-muted/40 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div>
                    <span className="font-semibold text-foreground">Detected format: </span>
                    <span className="text-primary font-medium">{importDetectedFormat}</span>
                  </div>
                </div>
                <Badge variant="secondary" className="font-mono text-[11px] font-semibold">
                  {importPreviewItems.length} lines
                </Badge>
              </div>
            )}

            {/* Diff Analysis Loading State */}
            {previewDiffMutation.isPending && (
              <div className="p-6 text-center border border-dashed rounded-lg bg-muted/20 space-y-2">
                <RefreshCw className="w-5 h-5 text-primary animate-spin mx-auto" />
                <p className="text-xs font-semibold text-foreground">
                  Analyzing price differences against current ERP rates...
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Comparing {importPreviewItems.length} lines against database records
                </p>
              </div>
            )}

            {/* Price Diff Comparison & Acceptance Section */}
            {diffSummary && !previewDiffMutation.isPending && (
              <div className="space-y-3 pt-1">
                {/* Summary Metric Header */}
                <div className="bg-muted/40 p-3 rounded-lg border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-foreground flex items-center gap-2">
                        <span>Price Modifications Summary</span>
                        <Badge variant="outline" className="text-[10px]">
                          {diffSummary.supplierName}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {diffSummary.pricelistExists
                          ? `Comparison with active price list in system. Review changes before confirming.`
                          : `New price list for ${diffSummary.supplierName}. All lines will be registered as new.`}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                        Net Price Impact
                      </span>
                      <span
                        className={`text-sm font-mono font-bold ${diffSummary.netVariance > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : diffSummary.netVariance < 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-foreground"
                          }`}
                      >
                        {diffSummary.netVariance > 0 ? "+" : ""}
                        {diffSummary.netVariance.toLocaleString("de-DE", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{" "}
                        €
                      </span>
                    </div>
                  </div>

                  {/* KPI Badges */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/60">
                    <Badge variant="outline" className="text-[11px] font-mono">
                      {diffSummary.totalLines} lines in file
                    </Badge>
                    {diffSummary.increasedCount > 0 && (
                      <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[11px] font-mono">
                        +{diffSummary.increasedCount} increases
                      </Badge>
                    )}
                    {diffSummary.decreasedCount > 0 && (
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-mono">
                        -{diffSummary.decreasedCount} reductions
                      </Badge>
                    )}
                    {diffSummary.newLines > 0 && (
                      <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[11px] font-mono">
                        +{diffSummary.newLines} new lines
                      </Badge>
                    )}
                    {diffSummary.incotermChanged && (
                      <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[11px] font-mono">
                        Incoterm: {diffSummary.currentIncoterm} → {diffSummary.newIncoterm}
                      </Badge>
                    )}
                    {diffSummary.unchangedLines > 0 && (
                      <Badge variant="secondary" className="text-[11px] font-mono">
                        {diffSummary.unchangedLines} unchanged
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Filter Pills Toolbar */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <span className="text-[11px] font-medium text-muted-foreground mr-0.5">View:</span>
                    <button
                      type="button"
                      onClick={() => setDiffFilter("all")}
                      className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${diffFilter === "all"
                        ? "bg-primary text-primary-foreground font-semibold shadow-2xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                        }`}
                    >
                      All ({diffSummary.totalLines})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiffFilter("changed")}
                      className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${diffFilter === "changed"
                        ? "bg-primary text-primary-foreground font-semibold shadow-2xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                        }`}
                    >
                      Modifications ({diffSummary.updatedLines + diffSummary.newLines})
                    </button>
                    {diffSummary.increasedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiffFilter("increased")}
                        className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${diffFilter === "increased"
                          ? "bg-rose-600 text-white font-semibold shadow-2xs"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
                          }`}
                      >
                        Increases ({diffSummary.increasedCount})
                      </button>
                    )}
                    {diffSummary.decreasedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiffFilter("decreased")}
                        className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${diffFilter === "decreased"
                          ? "bg-emerald-600 text-white font-semibold shadow-2xs"
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                          }`}
                      >
                        Reductions ({diffSummary.decreasedCount})
                      </button>
                    )}
                    {diffSummary.newLines > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiffFilter("new")}
                        className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${diffFilter === "new"
                          ? "bg-blue-600 text-white font-semibold shadow-2xs"
                          : "bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20"
                          }`}
                      >
                        New Lines ({diffSummary.newLines})
                      </button>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0 font-mono">
                    Showing{" "}
                    {
                      diffSummary.items.filter((it) => {
                        if (diffFilter === "all") return true;
                        if (diffFilter === "changed")
                          return it.status === "increased" || it.status === "decreased" || it.status === "new";
                        if (diffFilter === "increased") return it.status === "increased";
                        if (diffFilter === "decreased") return it.status === "decreased";
                        if (diffFilter === "new") return it.status === "new";
                        if (diffFilter === "unchanged") return it.status === "unchanged";
                        return true;
                      }).length
                    }{" "}
                    rows
                  </span>
                </div>

                {/* Comparison Table */}
                <div className="max-h-56 overflow-y-auto border rounded-md">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted sticky top-0 border-b">
                      <tr>
                        <th className="p-2">Tower</th>
                        <th className="p-2">Component / SAP</th>
                        <th className="p-2 text-right">Current Price</th>
                        <th className="p-2 text-right">New Price</th>
                        <th className="p-2 text-right">Difference</th>
                        <th className="p-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {diffSummary.items
                        .filter((it) => {
                          if (diffFilter === "all") return true;
                          if (diffFilter === "changed")
                            return it.status === "increased" || it.status === "decreased" || it.status === "new";
                          if (diffFilter === "increased") return it.status === "increased";
                          if (diffFilter === "decreased") return it.status === "decreased";
                          if (diffFilter === "new") return it.status === "new";
                          if (diffFilter === "unchanged") return it.status === "unchanged";
                          return true;
                        })
                        .slice(0, 100)
                        .map((it, idx) => (
                          <tr
                            key={idx}
                            className={`hover:bg-muted/40 transition-colors ${it.status === "increased"
                              ? "bg-rose-500/[0.04]"
                              : it.status === "decreased"
                                ? "bg-emerald-500/[0.04]"
                                : it.status === "new"
                                  ? "bg-blue-500/[0.04]"
                                  : ""
                              }`}
                          >
                            <td className="p-2 font-mono font-medium">{it.towerModel}</td>
                            <td className="p-2">
                              <div className="truncate max-w-[220px] font-medium">{it.componentName}</div>
                              {it.sapCode && (
                                <div className="text-[10px] font-mono text-muted-foreground">
                                  SAP: {it.sapCode}
                                </div>
                              )}
                            </td>
                            <td className="p-2 text-right font-mono text-muted-foreground">
                              {it.currentPrice !== null ? `${it.currentPrice.toFixed(2)} €` : "—"}
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-foreground">
                              {it.newPrice.toFixed(2)} €
                            </td>
                            <td className="p-2 text-right font-mono">
                              {it.status === "increased" ? (
                                <span className="text-rose-600 dark:text-rose-400 font-bold">
                                  +{it.diff.toFixed(2)} € (+{it.pctChange}%)
                                </span>
                              ) : it.status === "decreased" ? (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  {it.diff.toFixed(2)} € ({it.pctChange}%)
                                </span>
                              ) : it.status === "new" ? (
                                <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                  +{it.newPrice.toFixed(2)} € (new)
                                </span>
                              ) : (
                                <span className="text-muted-foreground">0.00 € (0%)</span>
                              )}
                            </td>
                            <td className="p-2 text-center">
                              {it.status === "increased" ? (
                                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[10px]">
                                  Increased
                                </Badge>
                              ) : it.status === "decreased" ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px]">
                                  Decreased
                                </Badge>
                              ) : it.status === "new" ? (
                                <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[10px]">
                                  New Line
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground text-[10px]">
                                  Unchanged
                                </Badge>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {/* Buyer Confirmation & Acceptance Box */}
                <div
                  className={`rounded-lg border-2 p-3.5 transition-all ${isDiffConfirmed
                    ? "border-primary bg-primary/[0.06]"
                    : "border-primary/30 bg-primary/[0.02] hover:border-primary/50"
                    }`}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="confirm-price-updates"
                      checked={isDiffConfirmed}
                      onCheckedChange={(checked) => setIsDiffConfirmed(Boolean(checked))}
                      className="mt-0.5 cursor-pointer data-[state=checked]:bg-primary"
                    />
                    <div className="grid gap-1">
                      <label
                        htmlFor="confirm-price-updates"
                        className="text-xs font-semibold text-foreground cursor-pointer leading-tight select-none"
                      >
                        I have reviewed the price modifications and confirm applying these updates to the official price list for{" "}
                        <span className="font-bold underline text-primary">
                          {(dbSuppliers || []).find((s) => s.id === importSelectedSupplierId)?.name || diffSummary.supplierName}
                        </span>.
                      </label>
                      <p className="text-[11px] text-muted-foreground">
                        {diffSummary.updatedLines > 0 ? (
                          <span>
                            Validation gate: <strong className="text-foreground">{diffSummary.updatedLines} existing price lines</strong> will be updated in the system ({diffSummary.increasedCount} increases, {diffSummary.decreasedCount} reductions).
                          </span>
                        ) : diffSummary.newLines > 0 ? (
                          <span>All {diffSummary.newLines} lines will be registered as active reference pricing.</span>
                        ) : (
                          <span>All prices in file match current records; no lines will be modified.</span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsImportModalOpen(false)}>
              Close
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmImport}
              disabled={
                !importSelectedSupplierId ||
                supplierValidationStatus.status === "mismatch" ||
                importPreviewItems.length === 0 ||
                !isDiffConfirmed ||
                importItemsMutation.isPending ||
                previewDiffMutation.isPending
              }
              className={isDiffConfirmed ? "bg-primary font-bold shadow-xs cursor-pointer" : ""}
            >
              {importItemsMutation.isPending
                ? "Applying Updates..."
                : isDiffConfirmed
                  ? "Confirm & Apply Updates"
                  : "Review & Check Box to Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Bulk Import Logistics Agreements from Excel */}
      <Dialog open={isLogisticsImportModalOpen} onOpenChange={setIsLogisticsImportModalOpen}>
        <DialogContent className="sm:max-w-[850px] max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Truck className="w-4 h-4 text-primary" />
              Upload Logistics Agreements from Excel (.xlsx)
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Select supplier, upload completed freight offer and review tier differences before confirming.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 flex-1 overflow-y-auto">
            {/* Supplier Select */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold">
                  Supplier <span className="text-destructive">*</span>
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  ({suppliersForActiveCategory.length} registered for {activeCategory})
                </span>
              </div>
              <div className="w-full max-w-sm">
                <Select
                  value={logisticsImportSelectedSupplierId}
                  onValueChange={(val) => {
                    setLogisticsImportSelectedSupplierId(val);
                    setLogisticsImportFileName("");
                    setLogisticsImportPreviewAgreements([]);
                    setLogisticsDiffSummary(null);
                    setIsLogisticsDiffConfirmed(false);
                    setLogisticsDiffFilter("all");
                    setLogisticsSupplierValidationStatus({ status: "idle", message: "" });
                    if (logisticsFileInputRef.current) logisticsFileInputRef.current.value = "";
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select supplier registered for this component..." />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliersForActiveCategory.length === 0 ? (
                      <div className="p-2 text-xs text-muted-foreground text-center">
                        No suppliers assigned to {activeCategory} in Suppliers database.
                      </div>
                    ) : (
                      suppliersForActiveCategory.map((s) => (
                        <SelectItem key={s.id} value={s.id} className="text-xs">
                          {s.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              {!logisticsImportSelectedSupplierId ? (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  Please select the supplier before uploading the logistics Excel file.
                </p>
              ) : (
                <div className="mt-2 flex items-center justify-between bg-muted/40 border border-border/80 rounded-md p-2.5">
                  <div className="text-[11px] text-muted-foreground pr-2">
                    <span className="font-semibold text-foreground">Need the template?</span> Download pre-filled Excel with current logistics tiers for{" "}
                    <span className="font-medium text-foreground">
                      {(dbSuppliers || []).find((s) => s.id === logisticsImportSelectedSupplierId)?.name}
                    </span>.
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadLogisticsTemplate}
                    className="h-7 text-xs gap-1.5 px-2.5 shrink-0 cursor-pointer font-medium hover:bg-background shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5 text-primary" />
                    Download Template (.xlsx)
                  </Button>
                </div>
              )}
            </div>

            {/* File Upload Box */}
            <div
              className={`border-2 border-dashed rounded-lg p-6 text-center transition-all ${!logisticsImportSelectedSupplierId
                ? "border-muted/60 bg-muted/10 opacity-60 cursor-not-allowed"
                : "border-border hover:bg-muted/20 cursor-pointer"
                }`}
              onClick={() => {
                if (!logisticsImportSelectedSupplierId) {
                  toast.warning("Please select a supplier first before uploading the Excel file.");
                  return;
                }
                logisticsFileInputRef.current?.click();
              }}
            >
              <input
                type="file"
                ref={logisticsFileInputRef}
                disabled={!logisticsImportSelectedSupplierId}
                onChange={handleLogisticsExcelFileSelect}
                accept=".xlsx, .xls, .csv"
                className="hidden"
              />
              <FileSpreadsheet className="w-10 h-10 mx-auto mb-2 text-primary opacity-60" />
              <p className="text-xs font-medium text-foreground">
                {!logisticsImportSelectedSupplierId
                  ? "Select a supplier above to enable file upload"
                  : logisticsImportFileName
                    ? logisticsImportFileName
                    : "Click to select or drag and drop Logistics Excel file"}
              </p>
              <p className="text-[11px] text-muted-foreground mt-1">
                Reads destination, currency, exchange rate, and supplier-specific volume discount tiers
              </p>
            </div>

            {/* Validation Status Banners */}
            {logisticsSupplierValidationStatus.status === "mismatch" && (
              <div className="p-3 rounded-lg border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Upload Blocked — Supplier Mismatch</span>
                  <p className="mt-0.5 leading-relaxed">{logisticsSupplierValidationStatus.message}</p>
                </div>
              </div>
            )}

            {logisticsSupplierValidationStatus.status === "valid" && (
              <div className="p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="font-medium">{logisticsSupplierValidationStatus.message}</span>
              </div>
            )}

            {logisticsSupplierValidationStatus.status === "unverified" && (
              <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span className="font-medium">{logisticsSupplierValidationStatus.message}</span>
              </div>
            )}

            {/* Diff Analysis Loading State */}
            {previewLogisticsDiffMutation.isPending && (
              <div className="p-6 text-center border border-dashed rounded-lg bg-muted/20 space-y-2">
                <RefreshCw className="w-5 h-5 text-primary animate-spin mx-auto" />
                <p className="text-xs font-semibold text-foreground">
                  Analyzing logistics rate differences against current ERP agreements...
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Comparing freight tiers across destinations for{" "}
                  {(dbSuppliers || []).find((s) => s.id === logisticsImportSelectedSupplierId)?.name}
                </p>
              </div>
            )}

            {/* Logistics Diff Comparison & Acceptance Section */}
            {logisticsDiffSummary && !previewLogisticsDiffMutation.isPending && (
              <div className="space-y-3 pt-1">
                {/* Summary Metric Header */}
                <div className="bg-muted/40 p-3 rounded-lg border space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-foreground flex items-center gap-2">
                        <span>Logistics Rate Modifications Summary</span>
                        <Badge variant="outline" className="text-[10px]">
                          {logisticsDiffSummary.supplierName}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Comparison of freight tiers per set against active logistics agreements.
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] uppercase font-semibold text-muted-foreground block">
                        Net Freight Impact (Base Tier)
                      </span>
                      <span
                        className={`text-sm font-mono font-bold ${logisticsDiffSummary.netVariance > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : logisticsDiffSummary.netVariance < 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-foreground"
                          }`}
                      >
                        {logisticsDiffSummary.netVariance > 0 ? "+" : ""}
                        {logisticsDiffSummary.netVariance.toLocaleString("de-DE", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{" "}
                        €/set
                      </span>
                    </div>
                  </div>

                  {/* KPI Badges */}
                  <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-border/60">
                    <Badge variant="outline" className="text-[11px] font-mono">
                      {logisticsDiffSummary.totalAgreements} agreements in file
                    </Badge>
                    {logisticsDiffSummary.increasedCount > 0 && (
                      <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[11px] font-mono">
                        +{logisticsDiffSummary.increasedCount} higher rates
                      </Badge>
                    )}
                    {logisticsDiffSummary.decreasedCount > 0 && (
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-mono">
                        -{logisticsDiffSummary.decreasedCount} reductions
                      </Badge>
                    )}
                    {logisticsDiffSummary.newCount > 0 && (
                      <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[11px] font-mono">
                        +{logisticsDiffSummary.newCount} new agreements
                      </Badge>
                    )}
                    {logisticsDiffSummary.unchangedCount > 0 && (
                      <Badge variant="secondary" className="text-[11px] font-mono">
                        {logisticsDiffSummary.unchangedCount} unchanged
                      </Badge>
                    )}
                  </div>
                </div>

                {/* Filter Pills Toolbar */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <span className="text-[11px] font-medium text-muted-foreground mr-0.5">View:</span>
                    <button
                      type="button"
                      onClick={() => setLogisticsDiffFilter("all")}
                      className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${logisticsDiffFilter === "all"
                        ? "bg-primary text-primary-foreground font-semibold shadow-2xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                        }`}
                    >
                      All ({logisticsDiffSummary.totalAgreements})
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogisticsDiffFilter("changed")}
                      className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${logisticsDiffFilter === "changed"
                        ? "bg-primary text-primary-foreground font-semibold shadow-2xs"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                        }`}
                    >
                      Modifications ({logisticsDiffSummary.updatedCount + logisticsDiffSummary.newCount})
                    </button>
                    {logisticsDiffSummary.increasedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setLogisticsDiffFilter("increased")}
                        className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${logisticsDiffFilter === "increased"
                          ? "bg-rose-600 text-white font-semibold shadow-2xs"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
                          }`}
                      >
                        Increases ({logisticsDiffSummary.increasedCount})
                      </button>
                    )}
                    {logisticsDiffSummary.decreasedCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setLogisticsDiffFilter("decreased")}
                        className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${logisticsDiffFilter === "decreased"
                          ? "bg-emerald-600 text-white font-semibold shadow-2xs"
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                          }`}
                      >
                        Reductions ({logisticsDiffSummary.decreasedCount})
                      </button>
                    )}
                    {logisticsDiffSummary.newCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setLogisticsDiffFilter("new")}
                        className={`text-[11px] px-2.5 py-1 rounded cursor-pointer transition-colors ${logisticsDiffFilter === "new"
                          ? "bg-blue-600 text-white font-semibold shadow-2xs"
                          : "bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20"
                          }`}
                      >
                        New Agreements ({logisticsDiffSummary.newCount})
                      </button>
                    )}
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0 font-mono">
                    Showing{" "}
                    {
                      logisticsDiffSummary.items.filter((it) => {
                        if (logisticsDiffFilter === "all") return true;
                        if (logisticsDiffFilter === "changed")
                          return it.status === "increased" || it.status === "decreased" || it.status === "new";
                        if (logisticsDiffFilter === "increased") return it.status === "increased";
                        if (logisticsDiffFilter === "decreased") return it.status === "decreased";
                        if (logisticsDiffFilter === "new") return it.status === "new";
                        if (logisticsDiffFilter === "unchanged") return it.status === "unchanged";
                        return true;
                      }).length
                    }{" "}
                    routes
                  </span>
                </div>

                {/* Comparison Table */}
                <div className="max-h-56 overflow-y-auto border rounded-md">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted sticky top-0 border-b">
                      <tr>
                        <th className="p-2">Destination & Routing</th>
                        <th className="p-2">Destination Type</th>
                        <th className="p-2">Provider & Incoterm</th>
                        <th className="p-2 text-right">Current Rate</th>
                        <th className="p-2 text-right">New Rate</th>
                        <th className="p-2 text-right">Difference</th>
                        <th className="p-2 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {logisticsDiffSummary.items
                        .filter((it) => {
                          if (logisticsDiffFilter === "all") return true;
                          if (logisticsDiffFilter === "changed")
                            return it.status === "increased" || it.status === "decreased" || it.status === "new";
                          if (logisticsDiffFilter === "increased") return it.status === "increased";
                          if (logisticsDiffFilter === "decreased") return it.status === "decreased";
                          if (logisticsDiffFilter === "new") return it.status === "new";
                          if (logisticsDiffFilter === "unchanged") return it.status === "unchanged";
                          return true;
                        })
                        .map((it, idx) => (
                          <tr
                            key={idx}
                            className={`hover:bg-muted/40 transition-colors ${it.status === "increased"
                              ? "bg-rose-500/[0.04]"
                              : it.status === "decreased"
                                ? "bg-emerald-500/[0.04]"
                                : it.status === "new"
                                  ? "bg-blue-500/[0.04]"
                                  : ""
                              }`}
                          >
                            <td className="p-2">
                              <div className="font-medium text-foreground">{it.destinationName}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {it.originCountry || "Origin"} → {it.destinationCountry || "EU"}{it.transitTimeWeeks ? ` · ${it.transitTimeWeeks} wks` : ""}
                              </div>
                              {it.changedTiersSummary && (
                                <div className="mt-1 text-[10px] font-mono text-primary font-medium bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded inline-block max-w-md">
                                  {it.changedTiersSummary}
                                </div>
                              )}
                            </td>
                            <td className="p-2">
                              <Badge variant="outline" className="text-[10px]">
                                {it.deliveryDestinationType === "direct_to_site" ? "Direct to Site" : "To Tower Mfr"}
                              </Badge>
                            </td>
                            <td className="p-2">
                              <div className="truncate max-w-[150px] font-medium">{it.logisticsProvider}</div>
                              <div className="text-[10px] font-mono text-muted-foreground">{it.incoterm}</div>
                            </td>
                            <td className="p-2 text-right font-mono text-muted-foreground">
                              <div>{it.currentCostPerSet !== null ? `${it.currentCostPerSet.toLocaleString("en-US")} €` : "—"}</div>
                              {it.currentTiers && it.currentTiers.length > 1 && (
                                <div className="text-[9px] text-muted-foreground/70">
                                  T2: {it.currentTiers[1]?.costPerSet?.toLocaleString("en-US") ?? "—"} €
                                </div>
                              )}
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-foreground">
                              <div>{it.newCostPerSet.toLocaleString("en-US")} €</div>
                              {it.newTiers && it.newTiers.length > 1 && (
                                <div className="text-[9px] font-normal text-muted-foreground">
                                  T2: {it.newTiers[1]?.costPerSet?.toLocaleString("en-US") ?? "—"} €
                                </div>
                              )}
                            </td>
                            <td className="p-2 text-right font-mono">
                              {it.status === "increased" ? (
                                <span className="text-rose-600 dark:text-rose-400 font-bold">
                                  +{it.diff.toFixed(2)} € {it.pctChange !== 0 ? `(+${it.pctChange}%)` : ""}
                                </span>
                              ) : it.status === "decreased" ? (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  {it.diff.toFixed(2)} € {it.pctChange !== 0 ? `(${it.pctChange}%)` : ""}
                                </span>
                              ) : it.status === "new" ? (
                                <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                  +{it.newCostPerSet.toLocaleString("en-US")} € (new)
                                </span>
                              ) : (
                                <span className="text-muted-foreground">0.00 € (0%)</span>
                              )}
                            </td>
                            <td className="p-2 text-center">
                              {it.status === "increased" ? (
                                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[10px]">
                                  Increased
                                </Badge>
                              ) : it.status === "decreased" ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px]">
                                  Decreased
                                </Badge>
                              ) : it.status === "new" ? (
                                <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[10px]">
                                  New Agreement
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground text-[10px]">
                                  Unchanged
                                </Badge>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {/* Buyer Confirmation & Acceptance Box */}
                <div
                  className={`rounded-lg border-2 p-3.5 transition-all ${isLogisticsDiffConfirmed
                    ? "border-primary bg-primary/[0.06]"
                    : "border-primary/30 bg-primary/[0.02] hover:border-primary/50"
                    }`}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="confirm-logistics-updates"
                      checked={isLogisticsDiffConfirmed}
                      onCheckedChange={(checked) => setIsLogisticsDiffConfirmed(Boolean(checked))}
                      className="mt-0.5 cursor-pointer data-[state=checked]:bg-primary"
                    />
                    <div className="grid gap-1">
                      <label
                        htmlFor="confirm-logistics-updates"
                        className="text-xs font-semibold text-foreground cursor-pointer leading-tight select-none"
                      >
                        I have reviewed the freight modifications and confirm applying these updates to the official logistics agreements for{" "}
                        <span className="font-bold underline text-primary">
                          {(dbSuppliers || []).find((s) => s.id === logisticsImportSelectedSupplierId)?.name || logisticsDiffSummary.supplierName}
                        </span>.
                      </label>
                      <p className="text-[11px] text-muted-foreground">
                        {logisticsDiffSummary.updatedCount > 0 ? (
                          <span>
                            Validation gate: <strong className="text-foreground">{logisticsDiffSummary.updatedCount} agreements</strong> will be updated in the system ({logisticsDiffSummary.increasedCount} rate increases, {logisticsDiffSummary.decreasedCount} reductions).
                          </span>
                        ) : logisticsDiffSummary.newCount > 0 ? (
                          <span>All {logisticsDiffSummary.newCount} agreements will be registered as active logistics contracts.</span>
                        ) : (
                          <span>All freight rates in file match current records; no lines will be modified.</span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsLogisticsImportModalOpen(false)}>
              Close
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmLogisticsImport}
              disabled={
                !logisticsImportSelectedSupplierId ||
                logisticsSupplierValidationStatus.status === "mismatch" ||
                logisticsImportPreviewAgreements.length === 0 ||
                !isLogisticsDiffConfirmed ||
                importLogisticsAgreementsMutation.isPending ||
                previewLogisticsDiffMutation.isPending
              }
              className={isLogisticsDiffConfirmed ? "bg-primary font-bold shadow-xs cursor-pointer" : ""}
            >
              {importLogisticsAgreementsMutation.isPending
                ? "Applying Updates..."
                : isLogisticsDiffConfirmed
                  ? "Confirm & Apply Updates"
                  : "Review & Check Box to Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Create New Pricelist */}
      <Dialog open={isNewPricelistOpen} onOpenChange={setIsNewPricelistOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-primary" />
              New Price List — {newPlCategory}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
              <span>Destination:</span>
              <Badge
                variant="outline"
                className={`text-[9px] px-1.5 py-0 h-4 leading-tight font-medium ${getInternalsComponentDestination(newPlCategory) === "Direct to Site"
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                  : "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30"
                  }`}
              >
                {getInternalsComponentDestination(newPlCategory) === "Direct to Site"
                  ? "Direct to Site"
                  : "Tower Manufacturer"}
              </Badge>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Component System Selector */}
            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold">Component System *</Label>
              <Select
                value={newPlCategory}
                onValueChange={(val) => {
                  setNewPlCategory(val);
                  const aliases = getCategoryAliases(val);
                  const matched = (dbSuppliers || []).filter(
                    (s) => s.categories && aliases.some((a) => s.categories?.includes(a))
                  );
                  if (matched.length > 0) {
                    setNewPlSupplierId(matched[0].id);
                    if (matched[0].incoterm) setNewPlIncoterm(matched[0].incoterm);
                  }
                }}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {allComponents.map((c) => (
                    <SelectItem key={c.name} value={c.name} className="text-xs">
                      {c.name} — {c.destination === "Direct to Site" ? "Direct to Site" : "Tower Manufacturer"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Approved Supplier Selector */}
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold">Approved Supplier *</Label>
                <span className="text-[10px] text-muted-foreground font-mono">
                  {categorySuppliers.length} available
                </span>
              </div>
              <Select
                value={newPlSupplierId}
                onValueChange={(val) => {
                  setNewPlSupplierId(val);
                  const sup = (dbSuppliers || []).find((s) => s.id === val);
                  if (sup?.incoterm) {
                    setNewPlIncoterm(sup.incoterm);
                  }
                }}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select a supplier..." />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {categorySuppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Incoterm</Label>
                <Select value={newPlIncoterm} onValueChange={setNewPlIncoterm}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EXW" className="text-xs">EXW — Ex Works</SelectItem>
                    <SelectItem value="FCA" className="text-xs">FCA — Free Carrier</SelectItem>
                    <SelectItem value="DAP" className="text-xs">DAP — Delivered at Place</SelectItem>
                    <SelectItem value="DDP" className="text-xs">DDP — Delivered Duty Paid</SelectItem>
                    <SelectItem value="CIF" className="text-xs">CIF — Cost, Insurance & Freight</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Quotation Currency</Label>
                <Select value={newPlCurrency} onValueChange={setNewPlCurrency}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR" className="text-xs">EUR (€) — Euro</SelectItem>
                    <SelectItem value="USD" className="text-xs">USD ($) — US Dollar</SelectItem>
                    <SelectItem value="RMB" className="text-xs">RMB (¥) — Chinese Yuan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Year / Campaign</Label>
                <Input
                  type="number"
                  value={newPlYear}
                  onChange={(e) => setNewPlYear(parseInt(e.target.value) || 2027)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Negotiation Round</Label>
                <Select value={newPlRound} onValueChange={setNewPlRound}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Round 1" className="text-xs">Round 1 (Initial RFQ)</SelectItem>
                    <SelectItem value="Round 2" className="text-xs">Round 2 (Negotiation)</SelectItem>
                    <SelectItem value="Round 3" className="text-xs">Round 3 (Final Adjustment)</SelectItem>
                    <SelectItem value="Final / Awarded" className="text-xs">Final / Awarded</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold">Production Lead Time (weeks)</Label>
              <Input
                type="number"
                min={0}
                max={104}
                placeholder="E.g. 6 (manufacturing lead time defined by buyer)"
                value={newPlProductionTimeWeeks}
                onChange={(e) => setNewPlProductionTimeWeeks(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="grid gap-1.5">
              <Label className="text-xs font-semibold">Notes / Scope</Label>
              <Input
                placeholder="E.g. Offer with Landed DAP price at destination..."
                value={newPlNotes}
                onChange={(e) => setNewPlNotes(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsNewPricelistOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleCreatePricelist}
              disabled={!newPlSupplierId || createPricelistMutation.isPending}
            >
              {createPricelistMutation.isPending ? "Creating..." : "Create Price List"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 3. DETAIL / EDIT ITEMS MODAL */}
      <Dialog open={!!selectedPricelistId} onOpenChange={(open) => !open && setSelectedPricelistId(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center justify-between">
              <span>Price Lines: {detailsData?.header?.supplierName} ({detailsData?.header?.round})</span>
              <Badge variant="outline" className="font-mono text-xs">{detailsData?.items.length || 0} items</Badge>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Edit base manufacturing cost (Hollow Price) for each tower model. Final EXW price is automatically recalculated with LME copper index.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-2">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted sticky top-0 border-b">
                <tr>
                  <th className="p-2 font-semibold">Tower</th>
                  <th className="p-2 font-semibold">Component / SAP</th>
                  <th className="p-2 font-semibold text-center">Copper (kg)</th>
                  <th className="p-2 font-semibold text-right">Hollow Price</th>
                  <th className="p-2 font-semibold text-right">Calc. EXW Price</th>
                  <th className="p-2 font-semibold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {detailsData?.items.map((it) => (
                  <tr key={it.id} className="hover:bg-muted/40">
                    <td className="p-2 min-w-[220px]">
                      <div className="font-semibold text-xs text-foreground">
                        {it.fullTowerName || it.towerModel}
                      </div>
                      <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                        {it.towerModel}
                      </div>
                    </td>
                    <td className="p-2">
                      <div className="font-medium">{it.componentName}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">{it.sapCode || "-"}</div>
                    </td>
                    <td className="p-2 text-center font-mono">{it.cuContentKg} kg</td>
                    <td className="p-2 text-right">
                      {editingItemId === it.id ? (
                        <Input
                          type="number"
                          step="0.01"
                          value={editingHollowPrice}
                          onChange={(e) => setEditingHollowPrice(e.target.value)}
                          className="h-7 w-24 text-right inline-block text-xs"
                          autoFocus
                        />
                      ) : (
                        <span className="font-bold">{it.hollowPrice.toLocaleString("en-US", { minimumFractionDigits: 2 })} €</span>
                      )}
                    </td>
                    <td className="p-2 text-right font-mono font-medium text-emerald-600">
                      {(it.hollowPrice + (it.cuContentKg * currentCopper) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })} €
                    </td>
                    <td className="p-2 text-center">
                      {editingItemId === it.id ? (
                        <div className="flex items-center justify-center gap-1">
                          <Button size="sm" className="h-6 px-2 text-[10px]" onClick={() => updateItemMutation.mutate({ id: it.id, hollowPrice: parseFloat(editingHollowPrice) || 0 })} disabled={updateItemMutation.isPending}>
                            Save
                          </Button>
                          <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[10px]" onClick={() => setEditingItemId(null)}>
                            ✕
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
                          onClick={() => {
                            setEditingItemId(it.id);
                            setEditingHollowPrice(it.hollowPrice.toString());
                          }}
                        >
                          <Edit className="w-3 h-3 mr-1" /> Edit
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <DialogFooter className="border-t pt-3 flex justify-between items-center sm:justify-between">
            <span className="text-xs text-muted-foreground">
              Reference copper rate applied: <strong>{currentCopper} €/100kg</strong>
            </span>
            <Button variant="outline" size="sm" onClick={() => setSelectedPricelistId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
