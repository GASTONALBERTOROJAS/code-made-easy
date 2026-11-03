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
  Building,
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
  ChevronUp,
  Calculator,
  Download,
  Percent,
  Plus,
  Upload,
  FileCheck,
  Check,
  Wrench,
  MoreHorizontal,
  HelpCircle,
  Info,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";
import { cn } from "@/lib/utils";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
  getInternalsPricelistDetails,
  getInternalsMarketIndices,
  updateInternalsMarketIndex,
  getInternalsComparisonMatrix,
  getInternalsPvoSimulation,
  importInternalsPricelistItems,
  updateInternalsPricelistItem,
  updateInternalsPricelistMeta,
  createInternalsPricelist,
  getInternalsTowerBom,
  getCategoryAliases,
  type PricelistHeader,
  type PricelistItem,
  type MarketIndex,
  type ComparisonMatrixRow,
  type PvoSimulationResult,
} from "@/functions/internals-pricelists";
import { getInternalsSuppliers } from "@/functions/internals-suppliers";
import {
  INTERNALS_COMPONENTS,
  INTERNALS_CATEGORIES,
  getInternalsComponentDestination,
  type InternalsLogisticsDestination,
} from "@/lib/types";

export const Route = createFileRoute("/internals/pricelists")({
  loader: async () => {
    const [pricelistsData, marketIndices, matrixData, suppliersData, towerBomData, pvoData] = await Promise.all([
      getInternalsPricelists(),
      getInternalsMarketIndices(),
      getInternalsComparisonMatrix({ data: { category: "Supply Cable (LV)", destinationRegion: "DE", roundFilter: "Latest / Final", groupBy: "tower" } }),
      getInternalsSuppliers(),
      getInternalsTowerBom({ data: {} }),
      getInternalsPvoSimulation({ data: { category: "Supply Cable (LV)" } }),
    ]);
    return {
      pricelists: pricelistsData.pricelists,
      categories: pricelistsData.categories,
      marketIndices,
      matrix: matrixData,
      suppliers: suppliersData,
      towerBom: towerBomData,
      pvo: pvoData,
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters & Global State
  const [activeCategory, setActiveCategory] = useState<string>("Supply Cable (LV)");
  const [destinationFilter, setDestinationFilter] = useState<"ALL" | InternalsLogisticsDestination>("ALL");
  const [destRegion, setDestRegion] = useState<string>("DE");
  const [normFilter, setNormFilter] = useState<string>("ALL");
  const [roundFilter, setRoundFilter] = useState<string>("Latest / Final");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [viewMode, setViewMode] = useState<"tower" | "component">("tower");
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const toggleRowExpand = (towerModel: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(towerModel)) {
        next.delete(towerModel);
      } else {
        next.add(towerModel);
      }
      return next;
    });
  };

  const handleCategoryChange = (cat: string) => {
    setActiveCategory(cat);
    if (
      cat === "Cable Clamps" ||
      cat === "Powercable Clamps" ||
      cat === "Tower Bolts" ||
      cat === "Small Parts"
    ) {
      setViewMode("tower");
    }
    setExpandedRows(new Set());
  };

  const handleDestinationFilterChange = (dest: "ALL" | InternalsLogisticsDestination) => {
    setDestinationFilter(dest);
    if (dest !== "ALL") {
      const isCurrentInDest = INTERNALS_COMPONENTS.some(
        (c) => c.name === activeCategory && c.destination === dest
      );
      if (!isCurrentInDest) {
        const firstInDest = INTERNALS_COMPONENTS.find((c) => c.destination === dest);
        if (firstInDest) {
          handleCategoryChange(firstInDest.name);
        }
      }
    }
  };

  const handleToggleExpandAll = () => {
    if (expandedRows.size >= filteredMatrixRows.length && filteredMatrixRows.length > 0) {
      setExpandedRows(new Set());
    } else {
      setExpandedRows(new Set(filteredMatrixRows.map((r) => r.towerModel)));
    }
  };

  // Copper Rate State (Live Hedging Simulation)
  const [copperRateInput, setCopperRateInput] = useState<string>(
    loaderData.marketIndices.find((m) => m.id === "copper_lme")?.rate.toString() || "1245.55"
  );
  const [isEditingCopper, setIsEditingCopper] = useState(false);

  // Selected Pricelist Details Modal State
  const [selectedPricelistId, setSelectedPricelistId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingHollowPrice, setEditingHollowPrice] = useState<string>("");

  // SOW Dual Sourcing Sliders State (percentages summing to 100)
  const [sowLynxeo, setSowLynxeo] = useState<number>(54);
  const [sowFarEast, setSowFarEast] = useState<number>(46);

  // Excel Bulk Import Modal State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importTargetPricelistId, setImportTargetPricelistId] = useState<string>("");
  const [importPreviewItems, setImportPreviewItems] = useState<any[]>([]);
  const [importFileName, setImportFileName] = useState<string>("");
  const [importDetectedFormat, setImportDetectedFormat] = useState<string>("");
  const [importModalTab, setImportModalTab] = useState<"upload" | "templates">("upload");

  // Create Pricelist Dialog State
  const [isNewPricelistOpen, setIsNewPricelistOpen] = useState(false);
  const [newPlCategory, setNewPlCategory] = useState<string>("Supply Cable (LV)");
  const [newPlSupplierId, setNewPlSupplierId] = useState("");
  const [newPlYear, setNewPlYear] = useState<number>(2027);
  const [newPlRound, setNewPlRound] = useState<string>("Round 2");
  const [newPlCurrency, setNewPlCurrency] = useState<string>("EUR");
  const [newPlIncoterm, setNewPlIncoterm] = useState<string>("EXW");
  const [newPlNotes, setNewPlNotes] = useState<string>("");

  // --- QUERIES ---
  const { data: pricelistsData, refetch: refetchPricelists } = useQuery({
    queryKey: ["internals-pricelists", activeCategory],
    queryFn: () => getInternalsPricelists(),
    initialData: { pricelists: loaderData.pricelists, categories: loaderData.categories },
  });

  const { data: marketIndices, refetch: refetchIndices } = useQuery({
    queryKey: ["internals-market-indices"],
    queryFn: () => getInternalsMarketIndices(),
    initialData: loaderData.marketIndices,
  });

  const currentCopper = useMemo(() => {
    const idx = marketIndices.find((m) => m.id === "copper_lme");
    return idx ? idx.rate : 1245.55;
  }, [marketIndices]);

  const { data: matrixData, isFetching: isMatrixLoading, refetch: refetchMatrix } = useQuery({
    queryKey: ["internals-matrix", activeCategory, destRegion, currentCopper, normFilter, roundFilter, viewMode],
    queryFn: () =>
      getInternalsComparisonMatrix({
        data: {
          category: activeCategory,
          destinationRegion: destRegion,
          copperRateOverride: currentCopper,
          normFilter: normFilter === "ALL" ? undefined : normFilter,
          roundFilter: roundFilter,
          groupBy: viewMode,
        },
      }),
    initialData: loaderData.matrix,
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
    initialData: loaderData.pvo,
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
    initialData: loaderData.towerBom,
  });

  const { data: dbSuppliers } = useQuery({
    queryKey: ["internals-suppliers-all"],
    queryFn: () => getInternalsSuppliers(),
    initialData: loaderData.suppliers,
  });

  const categorySuppliers = useMemo(() => {
    if (!dbSuppliers) return [];
    const targetCat = newPlCategory || activeCategory;
    const aliases = getCategoryAliases(targetCat);
    const filtered = dbSuppliers.filter(
      (s) => s.categories && aliases.some((a) => s.categories?.includes(a))
    );
    return filtered.length > 0 ? filtered : dbSuppliers;
  }, [dbSuppliers, activeCategory, newPlCategory]);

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
      notes?: string;
    }) => createInternalsPricelist({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelists"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setIsNewPricelistOpen(false);
      setNewPlSupplierId("");
      setNewPlIncoterm("EXW");
      setNewPlNotes("");
      toast.success("New price list created successfully.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error creating price list");
    },
  });

  const importItemsMutation = useMutation({
    mutationFn: (data: { pricelistId: string; items: any[] }) =>
      importInternalsPricelistItems({ data }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelists"] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      queryClient.invalidateQueries({ queryKey: ["internals-pricelist-details"] });
      setIsImportModalOpen(false);
      setImportPreviewItems([]);
      setImportFileName("");
      setImportDetectedFormat("");
      toast.success(`Import completed: ${res.insertedCount} new lines, ${res.updatedCount} updated.`);
    },
    onError: (err: any) => {
      toast.error(err.message || "Error during import");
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

    createPricelistMutation.mutate({
      supplierId: sup.id,
      supplierName: sup.name,
      supplierCountry: sup.country || "Germany",
      category: newPlCategory || activeCategory,
      year: newPlYear,
      round: newPlRound,
      currency: newPlCurrency,
      notes: combinedNotes,
    });
  };

  // Excel File Parser for Bulk Quote Import
  const handleExcelFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: "binary" });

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
          targetSheetName = wb.SheetNames.find(s => s.toLowerCase().includes("27") || s.toLowerCase().includes("prysmian") || s.toLowerCase().includes("lynxeo") || s.toLowerCase().includes("zerbst")) || wb.SheetNames[0];
        }

        const ws = wb.Sheets[targetSheetName];
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        const parsedItems: any[] = [];

        if (isClampMatrix) {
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
          let headerRowIdx = 2;
          for (let r = 0; r < Math.min(rows.length, 10); r++) {
            const rowStr = JSON.stringify(rows[r] || []).toLowerCase();
            if (rowStr.includes("tower") || rowStr.includes("hollow") || rowStr.includes("name") || rowStr.includes("material")) {
              headerRowIdx = r;
              break;
            }
          }

          const headers = (rows[headerRowIdx] || []).map((h: any) => String(h || "").trim().toLowerCase());
          const towerIdx = headers.findIndex(h => h.includes("tower") || h === "torre");
          const nameIdx = headers.findIndex(h => h.includes("name") || h.includes("component") || h.includes("material"));
          const sapIdx = headers.findIndex(h => h.includes("sap"));
          const nxIdx = headers.findIndex(h => h.includes("nx"));
          const normIdx = headers.findIndex(h => h.includes("norm"));
          const cuKgIdx = headers.findIndex(h => h.includes("cu-content") || h.includes("cu-zahl") || h.includes("cobre"));
          const hollowIdx = headers.findIndex(h => h.includes("hollow") || h.includes("base") || h.includes("fca"));
          const qtyIdx = headers.findIndex(h => h === "qty" || h.includes("quantity") || h.includes("cant"));
          const dapDEIdx = headers.findIndex(h => h.includes("dap de") || h.includes("deu/dnk") || h.includes("rostock"));
          const dapESIdx = headers.findIndex(h => h.includes("dap es") || h.includes("esp/prt") || h.includes("vicarli"));
          const dapTRIdx = headers.findIndex(h => h.includes("dap türkei") || h.includes("dap tur"));
          const dapCNIdx = headers.findIndex(h => h.includes("dap chn") || h.includes("dap china"));

          for (let r = headerRowIdx + 1; r < rows.length; r++) {
            const row = rows[r] || [];
            const tower = towerIdx >= 0 ? String(row[towerIdx] || "").trim() : "";
            const name = nameIdx >= 0 ? String(row[nameIdx] || "").trim() : "";
            if (!tower || !name) continue;

            parsedItems.push({
              towerModel: tower,
              componentName: name,
              sapCode: sapIdx >= 0 && row[sapIdx] ? String(row[sapIdx]).trim() : null,
              nxDoc: nxIdx >= 0 && row[nxIdx] ? String(row[nxIdx]).trim() : null,
              norm: normIdx >= 0 && row[normIdx] ? String(row[normIdx]).trim() : "IEC",
              cuContentKg: cuKgIdx >= 0 ? Number(row[cuKgIdx]) || 0 : 0,
              hollowPrice: hollowIdx >= 0 ? Number(row[hollowIdx]) || 1000 : 1000,
              quantity: qtyIdx >= 0 ? Number(row[qtyIdx]) || 1 : 1,
              salesPriceDapGermany: dapDEIdx >= 0 ? Number(row[dapDEIdx]) || null : null,
              salesPriceDapSpain: dapESIdx >= 0 ? Number(row[dapESIdx]) || null : null,
              salesPriceDapTurkey: dapTRIdx >= 0 ? Number(row[dapTRIdx]) || null : null,
              salesPriceDapChina: dapCNIdx >= 0 ? Number(row[dapCNIdx]) || null : null,
            });
          }
        }

        setImportPreviewItems(parsedItems);
        toast.info(`Excel parsed (${targetSheetName}): ${parsedItems.length} references processed.`);
      } catch (err: any) {
        toast.error("Error processing Excel file: " + err.message);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleConfirmImport = () => {
    if (!importTargetPricelistId) {
      toast.error("Please select the target price list.");
      return;
    }
    if (importPreviewItems.length === 0) {
      toast.error("No valid lines to import.");
      return;
    }
    importItemsMutation.mutate({
      pricelistId: importTargetPricelistId,
      items: importPreviewItems,
    });
  };

  const handleDownloadTabularTemplate = () => {
    const wb = XLSX.utils.book_new();
    const wsData = [
      [
        "Tower Model",
        "Component Name",
        "SAP Number",
        "NX Doc",
        "Norm",
        "Quantity",
        "Incoterm (EXW/FCA/DAP)",
        "Offered Price EUR",
        "Cu Content Kg",
        "Lead Time Weeks"
      ],
      [
        "TS105",
        "LV-Cable Set 3x240mm² 0.6/1kV",
        "8014520",
        "NX-DOC-10293",
        "IEC",
        1,
        "FCA",
        3850.00,
        182.50,
        6
      ],
      [
        "TS105-01",
        "LV-Cable Set 3x240mm² 0.6/1kV",
        "8014520",
        "NX-DOC-10293",
        "IEC",
        1,
        "FCA",
        3850.00,
        182.50,
        6
      ],
      [
        "TS125-01",
        "LV-Cable Set 3x240mm² 0.6/1kV",
        "8014521",
        "NX-DOC-10294",
        "IEC",
        1,
        "FCA",
        4420.00,
        215.00,
        6
      ],
      [
        "TS105",
        "Tower Bolts Foot Flange M48x380 10.9",
        "8025110",
        "NX-DOC-09941",
        "IEC",
        120,
        "DAP",
        18.50,
        0,
        4
      ],
      [
        "TS105",
        "Tower Bolts Flange T1-T2 M36x300 10.9",
        "8025111",
        "NX-DOC-09942",
        "IEC",
        96,
        "DAP",
        12.30,
        0,
        4
      ]
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    XLSX.utils.book_append_sheet(wb, ws, "Pricelist_Template");
    XLSX.writeFile(wb, "Nordex_Price_List_Template_Tabular.xlsx");
    toast.success("Tabular template downloaded successfully.");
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
        const existingRow = matrixData?.rows.find((r) => r.towerModel === tower);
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

      const rfqRows: any[] = itemsToExport.map((item: any) => ({
        "Tower Model": item.towerModel,
        "Full Tower Name": item.fullTowerName || item.towerModel,
        "Component Name": item.componentName,
        "SAP Number": item.sapCode || "",
        "NX Doc": item.nxDoc || "",
        "Norm": item.norm || "IEC",
        "Quantity": item.quantity || 1,
        "Cu Content Kg": item.cuContentKg || 0,
        "Flange Location": item.flangeLocation || "",
        "Incoterm (EXW / FCA / DAP) [SUPPLIER]": "",
        "Offered Price EUR [SUPPLIER]": "",
        "Delivery Lead Time Weeks [SUPPLIER]": "",
        "Comments / Notes [SUPPLIER]": "",
      }));

      if (rfqRows.length === 0) {
        const distinctTowers = Array.from(
          new Set(
            (towerBomData || [])
              .map((b) => b.towerModel)
              .concat(["TS105", "TS105-01", "TS105-04", "TS125-01", "TS140-01", "TS149-01", "TS164-00"])
          )
        );
        distinctTowers.forEach((tw) => {
          rfqRows.push({
            "Tower Model": tw,
            "Full Tower Name": `Tower ${tw}`,
            "Component Name": `${activeCategory} Kit for ${tw}`,
            "SAP Number": "",
            "NX Doc": "",
            "Norm": "IEC",
            "Quantity": 1,
            "Cu Content Kg": activeCategory.includes("Cable") ? 180 : 0,
            "Flange Location": activeCategory.includes("Bolt") ? "Foot Flange" : "",
            "Incoterm (EXW / FCA / DAP) [SUPPLIER]": "",
            "Offered Price EUR [SUPPLIER]": "",
            "Delivery Lead Time Weeks [SUPPLIER]": "",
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

  // Export Comparison Matrix to Excel (Peter Hennin Buyer Template)
  const handleExportMatrixToExcel = () => {
    if (!matrixData?.rows || matrixData.rows.length === 0) {
      toast.error("No matrix data to export.");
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

    // 1. All pricelists for activeCategory (matching category or any alias)
    const categoryPls = (pricelistsData?.pricelists || []).filter(
      (pl) => pl.category === activeCategory || aliases.includes(pl.category)
    );

    // Group pricelists by supplier name
    const plsBySupplier = new Map<string, typeof categoryPls>();
    categoryPls.forEach((pl) => {
      const key = pl.supplierName.trim().toLowerCase();
      if (!plsBySupplier.has(key)) {
        plsBySupplier.set(key, []);
      }
      plsBySupplier.get(key)!.push(pl);
    });

    // 2. All suppliers from dbSuppliers registered for this category
    const registeredSuppliers = (dbSuppliers || []).filter(
      (s) => s.categories && aliases.some((a) => s.categories?.includes(a))
    );

    // 3. Union of all suppliers: from registeredSuppliers + any supplier with a pricelist in categoryPls
    const allSuppliersMap = new Map<string, { id?: string; name: string; country?: string | null; status?: string }>();

    registeredSuppliers.forEach((s) => {
      allSuppliersMap.set(s.name.trim().toLowerCase(), {
        id: s.id,
        name: s.name,
        country: s.country,
        status: s.status,
      });
    });

    categoryPls.forEach((pl) => {
      const key = pl.supplierName.trim().toLowerCase();
      if (!allSuppliersMap.has(key)) {
        allSuppliersMap.set(key, {
          name: pl.supplierName,
          country: pl.supplierCountry,
          status: "active",
        });
      }
    });

    // 4. Split into withPriceList and withoutPriceList
    const withPriceList: Array<{
      name: string;
      country?: string | null;
      status: string;
      isAwarded: boolean;
      awardedSow: number;
      year: number;
    }> = [];

    const withoutPriceList: Array<{
      name: string;
      country?: string | null;
      status: string;
    }> = [];

    allSuppliersMap.forEach((sup, key) => {
      const pls = plsBySupplier.get(key);
      if (pls && pls.length > 0) {
        const primaryPl = pls.find((p) => p.isAwarded) || pls[0];
        withPriceList.push({
          name: sup.name,
          country: sup.country || primaryPl.supplierCountry,
          status: primaryPl.status || "Approved",
          isAwarded: !!primaryPl.isAwarded,
          awardedSow: primaryPl.awardedSow || 0,
          year: primaryPl.year,
        });
      } else {
        withoutPriceList.push({
          name: sup.name,
          country: sup.country,
          status: sup.status || "Active",
        });
      }
    });

    const total = allSuppliersMap.size;
    const coveredCount = withPriceList.length;
    const pendingCount = withoutPriceList.length;
    const percent = total > 0 ? Math.round((coveredCount / total) * 100) : 0;

    const awarded = withPriceList.filter((s) => s.isAwarded);
    const primaryYear = withPriceList[0]?.year || new Date().getFullYear();

    return {
      total,
      coveredCount,
      pendingCount,
      percent,
      withPriceList,
      withoutPriceList,
      awarded,
      primaryYear,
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
              const catPls = pricelistsData?.pricelists.filter((p) => p.category === activeCategory) || [];
              if (catPls.length > 0) {
                setImportTargetPricelistId(catPls[0].id);
              }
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
        const filteredComponents = INTERNALS_COMPONENTS.filter((comp) => {
          if (destinationFilter !== "ALL" && comp.destination !== destinationFilter) {
            return false;
          }
          return true;
        });

        // Ensure currentComponent is in the filtered list
        const currentComponent =
          filteredComponents.find((c) => c.name === activeCategory) ||
          filteredComponents[0] ||
          INTERNALS_COMPONENTS[0];
        const currentIndex = filteredComponents.findIndex((c) => c.name === currentComponent.name);
        const prevComponent = currentIndex > 0 ? filteredComponents[currentIndex - 1] : null;
        const nextComponent = currentIndex >= 0 && currentIndex < filteredComponents.length - 1 ? filteredComponents[currentIndex + 1] : null;

        // Group filtered components by category
        const categoryMap: Record<string, Array<(typeof INTERNALS_COMPONENTS)[number]>> = {};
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
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  destinationFilter === "ALL"
                    ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                    : "bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted border border-border/60"
                }`}
              >
                All ({INTERNALS_COMPONENTS.length})
              </button>
              <button
                type="button"
                onClick={() => handleDestinationFilterChange("Tower Manufacturer")}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                  destinationFilter === "Tower Manufacturer"
                    ? "bg-blue-600 text-white shadow-xs font-semibold"
                    : "bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 border border-blue-500/20"
                }`}
              >
                <span>Tower Manufacturer</span>
                <span className="text-[10px] font-mono opacity-80">
                  ({INTERNALS_COMPONENTS.filter((c) => c.destination === "Tower Manufacturer").length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleDestinationFilterChange("Direct to Site")}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                  destinationFilter === "Direct to Site"
                    ? "bg-emerald-600 text-white shadow-xs font-semibold"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/20"
                }`}
              >
                <span>Direct to Site</span>
                <span className="text-[10px] font-mono opacity-80">
                  ({INTERNALS_COMPONENTS.filter((c) => c.destination === "Direct to Site").length})
                </span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* 2. EXECUTIVE SOURCING SUMMARY STRIP */}
      <div className={`grid grid-cols-1 md:grid-cols-3 ${isCopperCategory ? "lg:grid-cols-4" : ""} gap-4 mb-6`}>
        {/* Card 1: Suppliers With Price List */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Suppliers With Price List
            </span>
            <Badge
              variant={supplierCoverage.percent === 100 ? "default" : "secondary"}
              className={`text-[10px] font-semibold ${
                supplierCoverage.percent === 100
                  ? "bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                  : ""
              }`}
            >
              {supplierCoverage.percent}% covered
            </Badge>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold tracking-tight text-foreground">
              {supplierCoverage.coveredCount}
              <span className="text-xs font-normal text-muted-foreground ml-1.5">
                / {supplierCoverage.total} registered
              </span>
            </div>
            <Progress
              value={supplierCoverage.percent}
              className="h-1.5 mt-2 bg-muted"
            />
          </div>
          <div className="text-[11px] text-muted-foreground mt-2 truncate">
            {supplierCoverage.withPriceList.length > 0 ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                {supplierCoverage.withPriceList.map((s) => (
                  <span
                    key={s.name}
                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted/60 text-foreground border border-border/60"
                  >
                    {s.name}
                    <span className="ml-1 text-[9px] text-emerald-600 dark:text-emerald-400 capitalize">
                      ({s.status})
                    </span>
                  </span>
                ))}
              </div>
            ) : (
              <span>No price lists registered for {activeCategory}</span>
            )}
          </div>
        </Card>

        {/* Card 2: Suppliers Without Price List */}
        <Card className={`p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between ${
          supplierCoverage.pendingCount > 0 ? "border-l-4 border-l-amber-500" : ""
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Suppliers Without Price List
            </span>
            <Badge
              variant="outline"
              className={`text-[10px] font-semibold ${
                supplierCoverage.pendingCount === 0
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                  : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"
              }`}
            >
              {supplierCoverage.pendingCount === 0 ? "All up to date" : "Missing quotes"}
            </Badge>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold tracking-tight text-foreground">
              {supplierCoverage.pendingCount}
              <span className="text-xs font-normal text-muted-foreground ml-1.5">
                suppliers pending
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground mt-2 min-h-[24px] flex items-center">
              {supplierCoverage.pendingCount > 0 ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {supplierCoverage.withoutPriceList.map((s) => (
                    <span
                      key={s.name}
                      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/10 text-amber-800 dark:text-amber-200 border border-amber-500/20"
                    >
                      {s.name}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  All registered suppliers have a definitive price list
                </span>
              )}
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground/80 mt-1">
            {supplierCoverage.pendingCount > 0
              ? "Suppliers registered for this category with no uploaded pricelist"
              : "100% price list coverage across qualified suppliers"}
          </div>
        </Card>

        {/* Card 3: Award & Commercial Status */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Award & Commercial Status
            </span>
            <Badge variant="outline" className="text-[10px] font-mono">
              {supplierCoverage.primaryYear}
            </Badge>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold tracking-tight text-foreground truncate">
              {supplierCoverage.awarded.length > 0
                ? supplierCoverage.awarded.map((a) => a.name).join(", ")
                : supplierCoverage.withPriceList.length > 0
                ? "Pending Award"
                : "No Quotes"}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1 truncate">
              {supplierCoverage.awarded.length > 0 ? (
                <span>
                  Awarded SOW:{" "}
                  <strong className="text-foreground">
                    {supplierCoverage.awarded
                      .map((a) => `${a.name} (${Math.round((a.awardedSow || 0) * 100)}%)`)
                      .join(", ")}
                  </strong>
                </span>
              ) : supplierCoverage.withPriceList.length > 0 ? (
                <span>
                  {supplierCoverage.withPriceList.length} definitive price {supplierCoverage.withPriceList.length === 1 ? "list" : "lists"} ready for allocation
                </span>
              ) : (
                <span>Upload a definitive price list to begin allocation</span>
              )}
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground/80 mt-2">
            Category: {activeCategory}
          </div>
        </Card>

        {/* Card 4 (Conditional): Copper LME Cash (Hedging) - No icons */}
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
            <div className="text-[11px] text-muted-foreground mt-1">
              Impacts copper adder formulas dynamically
            </div>
          </Card>
        )}
      </div>

      {/* 3. MAIN TABS INTERFACE */}
      <Tabs defaultValue="matrix" className="w-full">
        <TabsList className="grid grid-cols-3 max-w-xl mb-4 bg-muted/60 p-1">
          <TabsTrigger value="matrix" className="text-xs font-medium cursor-pointer">
            <Layers className="w-3.5 h-3.5 mr-1.5" />
            Comparison & Benchmark
          </TabsTrigger>
          <TabsTrigger value="pricelists" className="text-xs font-medium cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
            Supplier Offers ({activeCategoryPricelists.length})
          </TabsTrigger>
          <TabsTrigger value="pvo_simulator" className="text-xs font-medium cursor-pointer">
            <Calculator className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
            Annual Demand & PVO
          </TabsTrigger>
        </TabsList>

        {/* ============================================================== */}
        {/* TAB 1: MULTI-SUPPLIER BENCHMARK & COMPARISON MATRIX            */}
        {/* ============================================================== */}
        <TabsContent value="matrix" className="space-y-4">
          {/* Controls & Filters Bar */}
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

                {/* View Mode Toggle */}
                <div className="flex items-center rounded-lg border bg-background p-0.5 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setViewMode("tower")}
                    className={`text-xs px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all cursor-pointer font-medium ${
                      viewMode === "tower"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    }`}
                    title="Group by tower model and calculate total component kit price"
                  >
                    <Building className="w-3 h-3" /> Tower Model (Kit)
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("component")}
                    className={`text-xs px-2.5 py-1 rounded-md flex items-center gap-1.5 transition-all cursor-pointer font-medium ${
                      viewMode === "component"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    }`}
                    title="Show individual component item lines"
                  >
                    <Layers className="w-3 h-3" /> Components
                  </button>
                </div>

                {viewMode === "tower" && filteredMatrixRows.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleToggleExpandAll}
                    className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1 px-2.5 cursor-pointer"
                  >
                    {expandedRows.size >= filteredMatrixRows.length ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" /> Collapse All
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" /> Expand BOM ({filteredMatrixRows.length})
                      </>
                    )}
                  </Button>
                )}
              </div>

              {/* Secondary Filters: Ronda & Norma */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground">Round:</span>
                  <Select value={roundFilter} onValueChange={(val) => setRoundFilter(val)}>
                    <SelectTrigger className="w-36 text-xs h-8 bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {matrixData?.availableRounds.map((r) => (
                        <SelectItem key={r} value={r} className="text-xs">
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-medium text-muted-foreground">Standard:</span>
                  <div className="flex border rounded-md overflow-hidden bg-background">
                    {["ALL", "IEC", "UL/CSA"].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNormFilter(n)}
                        className={`text-[11px] px-2 py-0.5 transition-colors cursor-pointer ${
                          normFilter === n
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {n === "ALL" ? "All" : n}
                      </button>
                    ))}
                  </div>
                </div>

                <Badge variant="outline" className="text-[11px] text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/20 py-0.5 ml-1" title="Landed DAP: Delivery price at destination including freight and customs">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Landed DAP {destRegion}
                </Badge>
              </div>
            </div>
          </Card>

          {/* Onboarding Empty State if 0 Pricelists */}
          {activeCategoryPricelists.length === 0 ? (
            <Card className="p-8 border-dashed border-2 text-center bg-card/40 my-2">
              <div className="max-w-xl mx-auto space-y-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    No offers recorded for {CATEGORY_NAMES_MAP[activeCategory] || activeCategory}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    To start benchmarking, download the official RFQ template or import a supplier offer.
                  </p>
                </div>

                {/* 3 Steps Guide */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
                  <div className="p-3.5 rounded-lg border bg-background/60 shadow-2xs">
                    <div className="text-[10px] font-bold text-primary uppercase tracking-wider">Step 1</div>
                    <div className="text-xs font-semibold text-foreground mt-1">Download RFQ</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Official Excel template with all Nordex tower models and SAP codes.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg border bg-background/60 shadow-2xs">
                    <div className="text-[10px] font-bold text-primary uppercase tracking-wider">Step 2</div>
                    <div className="text-xs font-semibold text-foreground mt-1">Send to Tender</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Suppliers fill in their unit prices and delivery incoterms.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg border bg-background/60 shadow-2xs">
                    <div className="text-[10px] font-bold text-primary uppercase tracking-wider">Step 3</div>
                    <div className="text-xs font-semibold text-foreground mt-1">Upload Offer</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      The system automatically computes Landed DAP Cost and rankings.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 pt-2">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleDownloadOfficialRfqTemplate}
                    className="gap-1.5 text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Download Official RFQ
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (categorySuppliers.length > 0) {
                        setNewPlSupplierId(categorySuppliers[0].id);
                      }
                      setIsNewPricelistOpen(true);
                    }}
                    className="gap-1.5 text-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-primary" />
                    Create Manual Offer
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="overflow-hidden border-border">
              <div className="overflow-x-auto max-h-[620px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                    <tr>
                      <th className="p-3 font-semibold text-muted-foreground min-w-[200px]">
                        {viewMode === "tower" ? "Tower / Model (BOM)" : "Tower / Model"}
                      </th>
                      <th className="p-3 font-semibold text-muted-foreground min-w-[200px]">
                        {viewMode === "tower" ? "Kit / Configuration" : "Component / SAP"}
                      </th>
                      {viewMode === "tower" ? (
                        <th className="p-3 font-semibold text-muted-foreground text-center w-28">
                          Kit Items
                        </th>
                      ) : activeCategory === "Tower Bolts" ? (
                        <>
                          <th className="p-3 font-semibold text-muted-foreground text-center w-28">Flange</th>
                          <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY</th>
                        </>
                      ) : activeCategory === "Cable Clamps" ? (
                        <>
                          <th className="p-3 font-semibold text-muted-foreground text-center w-28">Material</th>
                          <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY / Tower</th>
                        </>
                      ) : (
                        <th className="p-3 font-semibold text-muted-foreground text-center w-24">Copper (kg)</th>
                      )}

                      {/* Dynamic Supplier Columns */}
                      {matrixData?.suppliers.map((sup) => (
                        <th
                          key={`${sup.name}_${sup.round}`}
                          className={`p-3 font-semibold text-center border-l min-w-[190px] ${
                            sup.isAwarded
                              ? "bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400"
                              : "text-muted-foreground"
                          }`}
                        >
                          <div className="flex items-center justify-center gap-1">
                            <span>{sup.name}</span>
                            {sup.isAwarded && (
                              <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-4">
                                {(sup.awardedSow * 100).toFixed(0)}% SOW
                              </Badge>
                            )}
                          </div>
                          <div className="text-[10px] font-normal text-muted-foreground">
                            {sup.country} · {sup.round}
                          </div>
                          <div className="text-[9px] font-mono text-muted-foreground/80 mt-0.5">
                            {viewMode === "tower" ? "Total Kit Landed DAP" : "Landed DAP Price"}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredMatrixRows.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="p-12 text-center text-muted-foreground">
                          <Search className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          <p className="text-sm font-semibold text-foreground">No towers found matching the selected filters</p>
                          <p className="text-xs text-muted-foreground mt-1">Try changing your search term or resetting standard and round filters.</p>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs mt-3 cursor-pointer"
                            onClick={() => {
                              setSearchTerm("");
                              setNormFilter("ALL");
                            }}
                          >
                            Reset Filters
                          </Button>
                        </td>
                      </tr>
                    ) : (
                      filteredMatrixRows.map((row, rIdx) => {
                    const isExpanded = expandedRows.has(row.towerModel);
                    const hasSubItems = row.subItems && row.subItems.length > 0;

                    return (
                      <Fragment key={row.towerModel || rIdx}>
                        <tr className="hover:bg-muted/30 transition-colors">
                          {/* Tower */}
                          <td className="p-3 text-foreground min-w-[240px]">
                            {viewMode === "tower" && hasSubItems ? (
                              <button
                                type="button"
                                onClick={() => toggleRowExpand(row.towerModel)}
                                className="flex items-start gap-2 text-left group w-full cursor-pointer"
                              >
                                <div
                                  className={`mt-0.5 p-1 rounded-md transition-colors ${
                                    isExpanded
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-muted text-muted-foreground group-hover:bg-primary/20 group-hover:text-primary"
                                  }`}
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="font-semibold text-[13px] leading-snug text-foreground">
                                    {row.fullTowerName || row.towerModel}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                    <Badge variant="secondary" className="font-mono text-[11px] py-0 px-1.5 font-medium">
                                      {row.towerModel}
                                    </Badge>
                                    {row.norm && (
                                      <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal">
                                        {row.norm}
                                      </Badge>
                                    )}
                                    <span className="text-[11px] text-primary font-medium hover:underline">
                                      {isExpanded
                                        ? "Hide BOM"
                                        : `View BOM (${row.subItems?.length || 0} items · ${row.totalQuantity || row.quantity || 1} pcs)`}
                                    </span>
                                  </div>
                                </div>
                              </button>
                            ) : (
                              <div>
                                <div className="font-semibold text-[13px] leading-snug text-foreground">
                                  {row.fullTowerName || row.towerModel}
                                </div>
                                <div className="flex items-center gap-1.5 mt-1">
                                  <Badge variant="secondary" className="font-mono text-[11px] py-0 px-1.5 font-medium">
                                    {row.towerModel}
                                  </Badge>
                                  {row.norm && (
                                    <Badge variant="outline" className="text-[10px] py-0 px-1 font-normal">
                                      {row.norm}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>

                          {/* Component Name & SAP */}
                          <td className="p-3">
                            <div className="font-medium text-foreground truncate max-w-[220px]" title={row.componentName}>
                              {row.componentName}
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono flex items-center gap-2">
                              <span>SAP: {row.sapCode}</span>
                              {row.nxDoc && row.nxDoc !== "-" && <span>NX: {row.nxDoc}</span>}
                            </div>
                          </td>

                          {/* Raw Material / Specs */}
                          {viewMode === "tower" ? (
                            <td className="p-3 text-center">
                              <Badge className="bg-primary/10 text-primary font-bold text-xs px-2 py-0.5 font-mono">
                                {row.totalQuantity || row.quantity || 1} pcs / kit
                              </Badge>
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                {row.itemCount ? `${row.itemCount} distinct items` : "Single kit"}
                              </div>
                            </td>
                          ) : activeCategory === "Tower Bolts" ? (
                            <>
                              <td className="p-3 text-center">
                                <span className="bg-muted px-2 py-0.5 rounded text-[11px] font-medium">
                                  {row.flangeLocation || "Flange"}
                                </span>
                              </td>
                              <td className="p-3 text-center font-mono font-bold text-primary">
                                {row.quantity || 1} pcs
                              </td>
                            </>
                          ) : activeCategory === "Cable Clamps" ? (
                            <>
                              <td className="p-3 text-center">
                                <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded text-[11px] font-medium">
                                  Polyamide PA6
                                </span>
                              </td>
                              <td className="p-3 text-center font-mono font-bold text-primary">
                                {row.quantity || 1} pcs
                              </td>
                            </>
                          ) : (
                            <td className="p-3 text-center font-mono font-medium">
                              {row.cuContentKg > 0 ? (
                                <span className="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded">
                                  {row.cuContentKg} kg
                                </span>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </td>
                          )}

                          {/* Dynamic Supplier Quotes */}
                          {matrixData?.suppliers.map((sup) => {
                            const quote = row.quotes[sup.name];
                            return (
                              <td
                                key={`${sup.name}_${sup.round}`}
                                className={`p-3 text-center border-l ${
                                  quote?.isLowest
                                    ? "bg-emerald-500/10 font-bold text-emerald-700 dark:text-emerald-300"
                                    : ""
                                }`}
                              >
                                {quote ? (
                                  <div>
                                    <div className="text-sm font-bold flex items-center justify-center gap-1">
                                      {quote.landedDap.toLocaleString("en-US", { minimumFractionDigits: 2 })} €
                                      {quote.isLowest && (
                                        <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0 h-3.5">
                                          ★ Top
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground flex items-center justify-center gap-1 mt-0.5">
                                      {quote.cuPrice > 0 ? (
                                        <span>H: {quote.hollowPrice.toFixed(0)}€ + Cu: {quote.cuPrice.toFixed(0)}€</span>
                                      ) : (
                                        <span>Base: {quote.hollowPrice.toFixed(0)}€</span>
                                      )}
                                      {quote.isDirectDap && (
                                        <Badge variant="outline" className="text-[8px] py-0 px-1 border-blue-400 text-blue-600">
                                          Official DAP
                                        </Badge>
                                      )}
                                    </div>

                                    {viewMode === "tower" && row.totalQuantity && row.totalQuantity > 1 && (
                                      <div className="text-[10px] text-muted-foreground font-mono">
                                        Avg: {(quote.landedDap / row.totalQuantity).toFixed(2)} €/pc
                                      </div>
                                    )}

                                    <div className="flex items-center justify-center gap-2 mt-0.5">
                                      {!quote.isLowest && quote.deltaPercent > 0 && (
                                        <span className="text-[10px] text-amber-600 font-medium">+{quote.deltaPercent}%</span>
                                      )}
                                      {quote.deltaYoYPercent !== null && (
                                        <span
                                          className={`text-[10px] font-semibold flex items-center ${
                                            quote.deltaYoYPercent < 0
                                              ? "text-emerald-600"
                                              : quote.deltaYoYPercent > 0
                                              ? "text-rose-600"
                                              : "text-muted-foreground"
                                          }`}
                                        >
                                          YoY: {quote.deltaYoYPercent > 0 ? "+" : ""}{quote.deltaYoYPercent}%
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>

                        {/* Nested Expandable Row with BOM Sub-Table */}
                        {viewMode === "tower" && isExpanded && hasSubItems && (
                          <tr className="bg-muted/15 border-b border-border/80">
                            <td colSpan={3 + (matrixData?.suppliers.length || 0)} className="p-3 pl-8">
                              <div className="bg-card/90 backdrop-blur-xs rounded-lg border border-border/80 p-3 shadow-xs">
                                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-border/50">
                                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                                    <Layers className="w-3.5 h-3.5 text-primary" />
                                    Component BOM Breakdown — {row.towerModel} ({row.subItems?.length || 0} items):
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">
                                    Total pieces in kit: <strong className="text-foreground font-mono">{row.totalQuantity || row.quantity} pcs</strong>
                                  </span>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs border-collapse">
                                    <thead>
                                      <tr className="border-b text-[10px] text-muted-foreground uppercase bg-muted/40">
                                        <th className="p-2 font-semibold">Component / Model</th>
                                        <th className="p-2 font-semibold">SAP / NX-Doc</th>
                                        <th className="p-2 font-semibold text-center">Quantity / Tower</th>
                                        {matrixData?.suppliers.map((sup) => (
                                          <th key={sup.name} className="p-2 font-semibold text-center border-l min-w-[130px]">
                                            {sup.name}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border/40">
                                      {row.subItems?.map((sub, sIdx) => (
                                        <tr key={sIdx} className="hover:bg-muted/30">
                                          <td className="p-2 font-medium text-foreground">{sub.componentName}</td>
                                          <td className="p-2 font-mono text-[11px] text-muted-foreground">
                                            {sub.sapCode} · {sub.nxDoc}
                                          </td>
                                          <td className="p-2 text-center font-mono font-bold text-primary">
                                            {sub.quantity} pcs
                                          </td>
                                          {matrixData?.suppliers.map((sup) => {
                                            const sq = sub.quotes[sup.name];
                                            return (
                                              <td key={sup.name} className="p-2 text-center border-l font-mono">
                                                {sq ? (
                                                  <div>
                                                    <span className="font-semibold text-foreground">
                                                      {sq.lineTotal.toLocaleString("en-US", { minimumFractionDigits: 2 })} €
                                                    </span>
                                                    <span className="text-[10px] text-muted-foreground block">
                                                      ({sq.unitPrice.toFixed(2)} €/pc)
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
        {/* TAB 2: PRICELISTS MANAGER & EXCEL IMPORT                       */}
        {/* ============================================================== */}
        <TabsContent value="pricelists" className="space-y-4">
          {/* Header Action Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-card/60 backdrop-blur-sm border rounded-lg">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                {activeCategory} Price Lists
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {categorySuppliers.length} approved supplier(s) in database for this category.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="text-xs gap-1.5 cursor-pointer"
                onClick={() => {
                  if (activeCategoryPricelists.length > 0) {
                    setImportTargetPricelistId(activeCategoryPricelists[0].id);
                  }
                  setIsImportModalOpen(true);
                }}
              >
                <Upload className="w-3.5 h-3.5 text-primary" />
                Upload Offer (Excel)
              </Button>

              <Button
                size="sm"
                className="text-xs gap-1.5 bg-primary text-primary-foreground font-medium shadow-xs cursor-pointer"
                onClick={() => {
                  if (categorySuppliers.length > 0) {
                    setNewPlSupplierId(categorySuppliers[0].id);
                  } else {
                    setNewPlSupplierId("");
                  }
                  setIsNewPricelistOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                New Price List
              </Button>
            </div>
          </div>

          {/* Cards Grid or Empty State */}
          {activeCategoryPricelists.length === 0 ? (
            <Card className="p-10 text-center border-dashed border-2 flex flex-col items-center justify-center bg-card/40">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                <FileSpreadsheet className="w-6 h-6 text-primary" />
              </div>
              <h3 className="text-base font-bold text-foreground">
                No offers recorded for {activeCategory}
              </h3>
              <p className="text-xs text-muted-foreground max-w-md mt-1 mb-6">
                No supplier price lists have been imported yet for this family in the current campaign. You can upload an Excel offer or create a new manual list.
              </p>
              <div className="flex items-center gap-3">
                <Button
                  size="sm"
                  className="text-xs gap-1.5 cursor-pointer"
                  onClick={() => {
                    if (categorySuppliers.length > 0) {
                      setNewPlSupplierId(categorySuppliers[0].id);
                    } else {
                      setNewPlSupplierId("");
                    }
                    setIsNewPricelistOpen(true);
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Price List
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs gap-1.5 cursor-pointer"
                  onClick={() => setIsImportModalOpen(true)}
                >
                  <Upload className="w-3.5 h-3.5 text-primary" />
                  Upload Offer (Excel)
                </Button>
              </div>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeCategoryPricelists.map((pl) => (
                <Card key={pl.id} className="p-5 border-border flex flex-col justify-between hover:shadow-md transition-shadow">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <h3 className="font-bold text-base text-foreground flex items-center gap-1.5">
                          {pl.supplierName}
                          <span className="text-xs font-normal text-muted-foreground">({pl.supplierCountry})</span>
                        </h3>
                        <div className="text-xs text-muted-foreground mt-0.5">{pl.round} · Campaign {pl.year}</div>
                      </div>
                      {pl.isAwarded ? (
                        <Badge className="bg-emerald-600 text-white text-xs">
                          <Award className="w-3 h-3 mr-1" />
                          {Math.round(pl.awardedSow * 100)}% SOW
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs text-muted-foreground">
                          {pl.status}
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                      {pl.notes || "Official price list uploaded by procurement buyer."}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-border flex items-center justify-between">
                    <div className="text-xs">
                      <span className="font-bold text-foreground">{pl.itemCount}</span>{" "}
                      <span className="text-muted-foreground">towers quoted</span>
                    </div>
                    <Button
                      variant="default"
                      size="sm"
                      className="text-xs cursor-pointer"
                      onClick={() => setSelectedPricelistId(pl.id)}
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      View / Edit Lines
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 3: PVO & MASTER SCHEDULE DEMAND                             */}
        {/* ============================================================== */}
        <TabsContent value="pvo_simulator" className="space-y-6">
          {/* Header Card with Real Demand from Master Schedule */}
          <Card className="p-6 border-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-emerald-600" />
                  Purchasing Volume Obligation (PVO) — Master Schedule Demand 2027
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Calculated in real-time by cross-referencing planned wind turbine deliveries with Landed DAP prices per region.
                </p>
              </div>
              <Badge className="bg-emerald-600 text-white font-mono text-xs px-3 py-1 self-start sm:self-auto">
                {pvoData?.totalWtg.toLocaleString("en-US")} Planned Wind Turbines
              </Badge>
            </div>

            {/* Regional Demand & 100% PVO Table */}
            <div className="overflow-x-auto border rounded-lg mb-6">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/70 border-b">
                  <tr>
                    <th className="p-3 font-semibold">Region / Delivery Hub</th>
                    <th className="p-3 font-semibold text-center w-28">Demand (WTG)</th>
                    {pvoData?.suppliers.map((sup) => (
                      <th key={sup} className="p-3 font-semibold text-right">
                        100% PVO {sup}
                      </th>
                    ))}
                    <th className="p-3 font-semibold text-center w-36">Best Regional Offer</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {pvoData?.regionalBreakdown.map((r) => (
                    <tr key={r.region} className="hover:bg-muted/30">
                      <td className="p-3 font-medium text-foreground">
                        {r.regionName}
                        <Badge variant="outline" className="ml-2 font-mono text-[10px]">{r.region}</Badge>
                      </td>
                      <td className="p-3 text-center font-bold font-mono">
                        {r.wtgCount} towers
                      </td>
                      {pvoData.suppliers.map((sup) => {
                        const pvo = r.supplierPvo[sup] || 0;
                        const isBest = sup === r.lowestSupplier;
                        return (
                          <td
                            key={sup}
                            className={`p-3 text-right font-mono ${
                              isBest ? "font-bold text-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20" : ""
                            }`}
                          >
                            {(pvo / 1_000_000).toFixed(2)} M€
                          </td>
                        );
                      })}
                      <td className="p-3 text-center">
                        <Badge className="bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[11px]">
                          ★ {r.lowestSupplier}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Dual Sourcing Simulator & Savings KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center pt-2 border-t">
              {/* Sliders */}
              <div className="space-y-6 bg-muted/30 p-5 rounded-lg border border-border">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                  Market Share Allocation (Dual Sourcing)
                </div>

                {/* Lynxeo Slider */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-semibold flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
                      Lynxeo (Poland / EU)
                    </span>
                    <span className="text-base font-bold text-emerald-600">{sowLynxeo}%</span>
                  </div>
                  <Slider
                    value={[sowLynxeo]}
                    max={100}
                    step={1}
                    onValueChange={(val) => {
                      const l = val[0];
                      setSowLynxeo(l);
                      setSowFarEast(100 - l);
                    }}
                  />
                  <div className="text-[11px] text-muted-foreground mt-1">
                    Primary European supplier · Lower freight & 0% tariff in EU
                  </div>
                </div>

                {/* Far East Slider */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-semibold flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-blue-500 inline-block" />
                      Far East Cable (China / Asia)
                    </span>
                    <span className="text-base font-bold text-blue-600">{sowFarEast}%</span>
                  </div>
                  <Slider
                    value={[sowFarEast]}
                    max={100}
                    step={1}
                    onValueChange={(val) => {
                      const f = val[0];
                      setSowFarEast(f);
                      setSowLynxeo(100 - f);
                    }}
                  />
                  <div className="text-[11px] text-muted-foreground mt-1">
                    Asian supplier · Lower manufacturing cost (Hollow)
                  </div>
                </div>
              </div>

              {/* Real-time KPI Card */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="p-4 bg-card border-border">
                  <div className="text-xs text-muted-foreground">Total Projected Spend</div>
                  <div className="text-2xl font-bold text-foreground mt-1">
                    {((pvoData?.totalProjectedCost || 0) / 1_000_000).toFixed(2)} M€
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">Contracted demand 2027</div>
                </Card>

                <Card className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/30">
                  <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Estimated Net Savings (YoY)</div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {((pvoData?.netSavings || 0) / 1_000).toFixed(0)} k€
                  </div>
                  <div className="text-[11px] text-emerald-600/80 font-medium mt-1">
                    {pvoData?.netSavingsPercent.toFixed(1)}% vs. 2026 Contract
                  </div>
                </Card>

                {pvoData?.spendPerSupplier.map((s) => (
                  <Card key={s.supplierName} className="p-4 bg-card border-border">
                    <div className="text-xs text-muted-foreground">Allocated Spend: {s.supplierName}</div>
                    <div className="text-lg font-bold text-foreground mt-1">
                      {(s.spendAmount / 1_000_000).toFixed(2)} M€
                    </div>
                    <div className="text-[11px] text-muted-foreground">Share: {s.sow}%</div>
                  </Card>
                ))}
              </div>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Modal: Bulk Import Excel */}
      <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
        <DialogContent className="sm:max-w-[780px] max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Upload className="w-4 h-4 text-primary" />
              Upload Supplier Offer from Excel (.xlsx)
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Import price lists in standard tabular format (Cables/Fasteners) or multi-column matrix format (Clamps).
            </DialogDescription>
          </DialogHeader>

          {/* Sub-Tabs: Upload vs Format Guide */}
          <div className="flex border-b pb-2 gap-2 mt-1">
            <button
              type="button"
              onClick={() => setImportModalTab("upload")}
              className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                importModalTab === "upload"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Upload className="w-3.5 h-3.5" /> Upload File
            </button>
            <button
              type="button"
              onClick={() => setImportModalTab("templates")}
              className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                importModalTab === "templates"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Supported Formats & Example Templates
            </button>
          </div>

          {importModalTab === "upload" ? (
            <div className="space-y-4 py-2 flex-1 overflow-y-auto">
              {/* Target Pricelist Select */}
              <div className="grid gap-1.5">
                <Label className="text-xs font-semibold">Target Price List</Label>
                <Select value={importTargetPricelistId} onValueChange={setImportTargetPricelistId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Select target price list..." />
                  </SelectTrigger>
                  <SelectContent>
                    {pricelistsData?.pricelists
                      .filter((p) => p.category === activeCategory)
                      .map((p) => (
                        <SelectItem key={p.id} value={p.id} className="text-xs">
                          {p.supplierName} ({p.round} · {p.year})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              {/* File Upload Box */}
              <div
                className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:bg-muted/20 transition-colors cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleExcelFileSelect}
                  accept=".xlsx, .xls, .csv"
                  className="hidden"
                />
                <FileSpreadsheet className="w-10 h-10 mx-auto mb-2 text-primary opacity-60" />
                <p className="text-xs font-medium text-foreground">
                  {importFileName ? importFileName : "Click to select or drag and drop Excel file"}
                </p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Automatically detects format (Tabular or Clamp Matrix)
                </p>
              </div>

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

              {/* Preview Table */}
              {importPreviewItems.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold">
                      Line Items Preview ({importPreviewItems.length} detected)
                    </span>
                    <Badge className="bg-emerald-600 text-white text-[10px]">Ready to Import</Badge>
                  </div>
                  <div className="max-h-48 overflow-y-auto border rounded-md">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-muted sticky top-0 border-b">
                        <tr>
                          <th className="p-2">Tower</th>
                          <th className="p-2">Component</th>
                          <th className="p-2">SAP</th>
                          <th className="p-2 text-center">Qty</th>
                          <th className="p-2 text-right">Quoted Price</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {importPreviewItems.slice(0, 15).map((it, idx) => (
                          <tr key={idx} className="hover:bg-muted/30">
                            <td className="p-2 font-mono font-medium">{it.towerModel}</td>
                            <td className="p-2 truncate max-w-[180px]">{it.componentName}</td>
                            <td className="p-2 font-mono text-muted-foreground">{it.sapCode || "-"}</td>
                            <td className="p-2 text-center font-mono font-semibold text-primary">{it.quantity || 1}</td>
                            <td className="p-2 text-right font-mono font-semibold text-emerald-600">{it.hollowPrice?.toFixed(2)} €</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Templates & Format Guide Tab */
            <div className="space-y-4 py-2 flex-1 overflow-y-auto pr-1">
              {/* Case 1: Tabular Format */}
              <Card className="p-4 border-border space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-foreground">Case 1: Standard Tabular Format</span>
                      <Badge variant="outline" className="text-[10px]">Cables · Fasteners · Equipment</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Traditional column-based structure where each row represents a product item or kit assigned to a tower.
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={handleDownloadTabularTemplate} className="gap-1.5 text-xs shrink-0 cursor-pointer">
                    <Download className="w-3.5 h-3.5 text-primary" /> Download Template (.xlsx)
                  </Button>
                </div>

                <div className="overflow-x-auto border rounded-md">
                  <table className="w-full text-[11px] text-left">
                    <thead className="bg-muted font-mono border-b text-foreground">
                      <tr>
                        <th className="p-2">Tower Model *</th>
                        <th className="p-2">Component Name *</th>
                        <th className="p-2">SAP Number</th>
                        <th className="p-2 text-center">Quantity</th>
                        <th className="p-2 text-center">Incoterm</th>
                        <th className="p-2 text-right">Quoted Price *</th>
                        <th className="p-2 text-right">Cu Content Kg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono">
                      <tr className="hover:bg-muted/20">
                        <td className="p-2 font-semibold">TS105</td>
                        <td className="p-2 text-foreground">LV-Cable Set 3x240mm²</td>
                        <td className="p-2 text-muted-foreground">8014520</td>
                        <td className="p-2 text-center">1</td>
                        <td className="p-2 text-center font-bold text-primary">FCA</td>
                        <td className="p-2 text-right text-emerald-600 font-semibold">3,850.00 €</td>
                        <td className="p-2 text-right">182.50 kg</td>
                      </tr>
                      <tr className="hover:bg-muted/20">
                        <td className="p-2 font-semibold">TS105</td>
                        <td className="p-2 text-foreground">Tower Bolts Foot Flange M48</td>
                        <td className="p-2 text-muted-foreground">8025110</td>
                        <td className="p-2 text-center">120</td>
                        <td className="p-2 text-center font-bold text-primary">DAP</td>
                        <td className="p-2 text-right text-emerald-600 font-semibold">18.50 €</td>
                        <td className="p-2 text-right">0 kg</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <span className="font-semibold text-foreground">ℹ️ Region & Landed Cost:</span> Supply regions are not selected in this Excel; they are configured in the ERP when onboarding the supplier. The ERP engine automatically computes delivery cost to authorized destinations.
                </div>
              </Card>

              {/* Case 2: Multi-Column Matrix Format */}
              <Card className="p-4 border-border space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-foreground">Case 2: Multi-Column Matrix Format</span>
                      <Badge variant="outline" className="text-[10px]">Clamps · Hardware Kits</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      Horizontal matrix structure (ID-Technik style). Unit prices (€/pc) and SAP codes are located in column headers, while rows detail quantities per tower model.
                    </p>
                  </div>
                  <Button size="sm" variant="default" onClick={handleDownloadMatrixTemplate} className="gap-1.5 text-xs shrink-0 cursor-pointer">
                    <Download className="w-3.5 h-3.5" /> Download Template (.xlsx)
                  </Button>
                </div>

                <div className="overflow-x-auto border rounded-md">
                  <table className="w-full text-[11px] text-left">
                    <tbody className="divide-y divide-border font-mono">
                      <tr className="bg-muted/50 font-semibold text-muted-foreground">
                        <td className="p-1.5 border-r">Row 2: Unit Prices</td>
                        <td className="p-1.5">Unit Price:</td>
                        <td className="p-1.5 font-bold text-emerald-600">4.85 €</td>
                        <td className="p-1.5 font-bold text-emerald-600">7.20 €</td>
                        <td className="p-1.5 font-bold text-emerald-600">1.45 €</td>
                      </tr>
                      <tr className="bg-muted font-bold text-foreground">
                        <td className="p-1.5 border-r">Row 3: Component</td>
                        <td className="p-1.5">Tower Model</td>
                        <td className="p-1.5">Clamp K 26/38</td>
                        <td className="p-1.5">Clamp K 50/75</td>
                        <td className="p-1.5">Rubber-inlay</td>
                      </tr>
                      <tr className="bg-muted/30 text-muted-foreground">
                        <td className="p-1.5 border-r">Row 4: SAP</td>
                        <td className="p-1.5">SAP Number</td>
                        <td className="p-1.5">8012615</td>
                        <td className="p-1.5">8021810</td>
                        <td className="p-1.5">8034501</td>
                      </tr>
                      <tr className="hover:bg-muted/20">
                        <td className="p-1.5 border-r text-muted-foreground">Rows 5+: Quantities</td>
                        <td className="p-1.5 font-semibold text-foreground">TS105</td>
                        <td className="p-1.5 font-bold text-primary">48 pcs</td>
                        <td className="p-1.5 font-bold text-primary">24 pcs</td>
                        <td className="p-1.5 font-bold text-primary">24 pcs</td>
                      </tr>
                      <tr className="hover:bg-muted/20">
                        <td className="p-1.5 border-r text-muted-foreground">Rows 5+: Quantities</td>
                        <td className="p-1.5 font-semibold text-foreground">TS125-01</td>
                        <td className="p-1.5 font-bold text-primary">60 pcs</td>
                        <td className="p-1.5 font-bold text-primary">30 pcs</td>
                        <td className="p-1.5 font-bold text-primary">30 pcs</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <span className="font-semibold text-foreground">ℹ️ How ERP calculates this:</span> The system multiplies each quantity by its column header unit price and sums all clamps to obtain the total kit price per tower.
                </div>
              </Card>
            </div>
          )}

          <DialogFooter className="border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsImportModalOpen(false)}>
              Close
            </Button>
            {importModalTab === "upload" && (
              <Button
                size="sm"
                onClick={handleConfirmImport}
                disabled={!importTargetPricelistId || importPreviewItems.length === 0 || importItemsMutation.isPending}
              >
                {importItemsMutation.isPending ? "Saving..." : "Confirm & Import"}
              </Button>
            )}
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
                className={`text-[9px] px-1.5 py-0 h-4 leading-tight font-medium ${
                  getInternalsComponentDestination(newPlCategory) === "Direct to Site"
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
                  {INTERNALS_COMPONENTS.map((c) => (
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
                      {s.name} ({s.country || "Global"})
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
