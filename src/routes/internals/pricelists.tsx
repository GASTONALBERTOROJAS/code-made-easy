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
} from "lucide-react";
import * as XLSX from "xlsx";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  SelectItem,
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
  type PricelistHeader,
  type PricelistItem,
  type MarketIndex,
  type ComparisonMatrixRow,
  type PvoSimulationResult,
} from "@/functions/internals-pricelists";
import { getInternalsSuppliers } from "@/functions/internals-suppliers";

export const Route = createFileRoute("/internals/pricelists")({
  loader: async () => {
    const [pricelistsData, marketIndices, matrixData, suppliersData, towerBomData, pvoData] = await Promise.all([
      getInternalsPricelists(),
      getInternalsMarketIndices(),
      getInternalsComparisonMatrix({ data: { category: "LV-Cables", destinationRegion: "DE", roundFilter: "Latest / Final", groupBy: "tower" } }),
      getInternalsSuppliers(),
      getInternalsTowerBom({ data: {} }),
      getInternalsPvoSimulation({ data: { category: "LV-Cables" } }),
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

const CATEGORY_NAMES_MAP: Record<string, string> = {
  "LV-Cables": "⚡ Cables de Baja Tensión (LV-Cables)",
  "MV-Cables": "🔌 Cables de Media Tensión (MV-Cables)",
  "Tower Bolts": "🔩 Tornillería de Torre (Tower Bolts)",
  "Cable Clamps": "🗜️ Abrazaderas de Cable (Cable Clamps)",
  "Busbars": "⚡ Barras Conductoras (Busbars)",
  "Ladders & Lifts": "🪜 Escaleras y Elevadores (Ladders & Lifts)",
  "Internal Platforms": "🏗️ Plataformas Interiores (Internal Platforms)",
  "Electrical & Lighting": "💡 Instalación Eléctrica e Iluminación (Electrical & Lighting)",
  "HVAC": "❄️ Ventilación y Climatización (HVAC)",
  "General": "📦 Componentes Generales (General)",
};

function InternalsPriceListPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const loaderData = Route.useLoaderData();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Filters & Global State
  const [activeCategory, setActiveCategory] = useState<string>("LV-Cables");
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
    if (cat === "Cable Clamps" || cat === "Tower Bolts") {
      setViewMode("tower");
    }
    setExpandedRows(new Set());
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

  // Tower BOM State
  const [bomSearchTerm, setBomSearchTerm] = useState<string>("");
  const [bomTowerFilter, setBomTowerFilter] = useState<string>("ALL");
  const [bomCategoryFilter, setBomCategoryFilter] = useState<string>("ALL");

  // Create Pricelist Dialog State
  const [isNewPricelistOpen, setIsNewPricelistOpen] = useState(false);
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
    return dbSuppliers.filter(
      (s) => s.categories && s.categories.includes(activeCategory)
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
      toast.success("Tasa de Cobre LME actualizada y cálculo recalculado.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error al actualizar cobre");
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: (data: { id: string; hollowPrice: number }) =>
      updateInternalsPricelistItem({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["internals-pricelist-details", selectedPricelistId] });
      queryClient.invalidateQueries({ queryKey: ["internals-matrix"] });
      setEditingItemId(null);
      toast.success("Precio base (Hollow) guardado exitosamente.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error al guardar precio");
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
      toast.success("Nueva lista de precios creada exitosamente.");
    },
    onError: (err: any) => {
      toast.error(err.message || "Error al crear la lista de precios");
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
      toast.success(`Importación completada: ${res.insertedCount} nuevas líneas, ${res.updatedCount} actualizadas.`);
    },
    onError: (err: any) => {
      toast.error(err.message || "Error en la importación");
    },
  });

  // --- HANDLERS ---
  const handleSaveCopper = () => {
    const val = parseFloat(copperRateInput);
    if (isNaN(val) || val <= 0) {
      toast.error("Introduce un valor numérico válido para el cobre.");
      return;
    }
    updateCopperMutation.mutate(val);
  };

  const handleCreatePricelist = () => {
    const sup = categorySuppliers.find((s) => s.id === newPlSupplierId);
    if (!sup) {
      toast.error("Selecciona un proveedor válido.");
      return;
    }
    const combinedNotes = newPlNotes
      ? `Incoterm: ${newPlIncoterm}. ${newPlNotes}`
      : `Incoterm: ${newPlIncoterm}`;

    createPricelistMutation.mutate({
      supplierId: sup.id,
      supplierName: sup.name,
      supplierCountry: sup.country || "Germany",
      category: activeCategory,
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
          setImportDetectedFormat("Matriz Multi-Columna (Abrazaderas / Modular Kits)");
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
                    componentName: `Abrazadera ${col.name}`,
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
          setImportDetectedFormat("Tabular Estándar (Cables / Tornillería por Columnas)");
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
        toast.info(`Excel leído (${targetSheetName}): ${parsedItems.length} referencias procesadas.`);
      } catch (err: any) {
        toast.error("Error al procesar el archivo Excel: " + err.message);
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleConfirmImport = () => {
    if (!importTargetPricelistId) {
      toast.error("Selecciona la lista de precios destino.");
      return;
    }
    if (importPreviewItems.length === 0) {
      toast.error("No hay líneas válidas para importar.");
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
    XLSX.writeFile(wb, "Plantilla_Nordex_Precios_Tabular.xlsx");
    toast.success("Plantilla Tabular descargada con éxito.");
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
    XLSX.writeFile(wb, "Plantilla_Nordex_Precios_Matriz_Clamps.xlsx");
    toast.success("Plantilla Matriz descargada con éxito.");
  };

  // Generate Official RFQ Template for Suppliers using Nordex Catalog Towers
  const handleDownloadOfficialRfqTemplate = () => {
    const wb = XLSX.utils.book_new();

    if (activeCategory === "Cable Clamps") {
      // 1. Matriz Clamps con Torres reales del Catálogo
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
      XLSX.writeFile(wb, `Nordex_RFQ_Oficial_Cable_Clamps_Torres_Catalogo.xlsx`);
      toast.success("Plantilla RFQ oficial de Cable Clamps generada con torres de catálogo.");
    } else {
      // 2. Tabular RFQ con Torres y Componentes reales del Catálogo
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
        "Incoterm (EXW / FCA / DAP) [PROVEEDOR]": "",
        "Precio Ofertado EUR [PROVEEDOR]": "",
        "Plazo Entrega Semanas [PROVEEDOR]": "",
        "Comentarios / Notas [PROVEEDOR]": "",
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
            "Incoterm (EXW / FCA / DAP) [PROVEEDOR]": "",
            "Precio Ofertado EUR [PROVEEDOR]": "",
            "Plazo Entrega Semanas [PROVEEDOR]": "",
            "Comentarios / Notas [PROVEEDOR]": "",
          });
        });
      }

      const ws = XLSX.utils.json_to_sheet(rfqRows);
      XLSX.utils.book_append_sheet(wb, ws, "RFQ_Template");
      XLSX.writeFile(wb, `Nordex_RFQ_Oficial_${activeCategory.replace(/\s+/g, "_")}_Torres_Catalogo.xlsx`);
      toast.success(`Plantilla RFQ oficial para ${activeCategory} generada con torres de catálogo.`);
    }
  };

  // Export Comparison Matrix to Excel (Peter Hennin Buyer Template)
  const handleExportMatrixToExcel = () => {
    if (!matrixData?.rows || matrixData.rows.length === 0) {
      toast.error("No hay datos en la matriz para exportar.");
      return;
    }

    const exportRows = matrixData.rows.map((r) => {
      const rowObj: Record<string, any> = {
        "Modelo de Torre": r.fullTowerName || r.towerModel,
        "Código Torre": r.towerModel,
        "Componente": r.componentName,
        "SAP Code": r.sapCode,
        "NX-Doc": r.nxDoc,
        "Norma": r.norm,
        "Cobre (kg)": r.cuContentKg,
        "Mejor Precio Landed": r.lowestLandedPrice,
        "Mejor Proveedor": r.lowestSupplier,
      };

      matrixData.suppliers.forEach((sup) => {
        const q = r.quotes[sup.name];
        if (q) {
          rowObj[`${sup.name} - Landed DAP (€)`] = q.landedDap;
          rowObj[`${sup.name} - Hollow Base (€)`] = q.hollowPrice;
          rowObj[`${sup.name} - Cobre (€)`] = q.cuPrice;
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
    toast.success("Archivo Excel exportado exitosamente.");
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

  // Filtered BOM items for Catalog Tab
  const uniqueBomTowers = useMemo(() => {
    if (!towerBomData) return [];
    const map = new Map<string, { model: string; fullName: string }>();
    towerBomData.forEach((b) => {
      if (b.towerModel && !map.has(b.towerModel)) {
        map.set(b.towerModel, {
          model: b.towerModel,
          fullName: b.fullTowerName || b.towerModel,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [towerBomData]);

  const filteredBomItems = useMemo(() => {
    if (!towerBomData) return [];
    return towerBomData.filter((item) => {
      const matchSearch =
        !bomSearchTerm ||
        item.componentName.toLowerCase().includes(bomSearchTerm.toLowerCase()) ||
        (item.sapCode && item.sapCode.toLowerCase().includes(bomSearchTerm.toLowerCase())) ||
        (item.nxDoc && item.nxDoc.toLowerCase().includes(bomSearchTerm.toLowerCase())) ||
        item.towerModel.toLowerCase().includes(bomSearchTerm.toLowerCase()) ||
        (item.fullTowerName && item.fullTowerName.toLowerCase().includes(bomSearchTerm.toLowerCase()));
      const matchTower = bomTowerFilter === "ALL" || item.towerModel === bomTowerFilter;
      const matchCat = bomCategoryFilter === "ALL" || item.category === bomCategoryFilter;
      return matchSearch && matchTower && matchCat;
    });
  }, [towerBomData, bomSearchTerm, bomTowerFilter, bomCategoryFilter]);

  return (
    <PageShell
      title="Price List & Sourcing Benchmark"
      subtitle="Base de datos de cotizaciones, materias primas indexadas, comparativa Landed Cost multi-ronda y PVO Master Schedule."
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="default"
            size="sm"
            onClick={handleDownloadOfficialRfqTemplate}
            className="text-xs font-semibold gap-1.5 cursor-pointer shadow-xs bg-primary text-primary-foreground hover:bg-primary/90"
            title="Descarga la plantilla Excel con todas las torres del catálogo para licitar esta categoría"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Descargar RFQ Oficial ({activeCategory})
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsImportModalOpen(true)}
            className="text-xs font-medium gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-primary" />
            Cargar Oferta Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsNewPricelistOpen(true)}
            className="text-xs font-medium gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-primary" />
            Nueva Lista
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportMatrixToExcel}
            className="text-xs font-medium gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-muted-foreground" />
            Exportar Benchmark
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              refetchPricelists();
              refetchIndices();
              refetchMatrix();
              refetchPvo();
              toast.info("Datos recargados");
            }}
            className="text-xs font-medium h-9 w-9 p-0"
            title="Recargar datos"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      }
    >
      {/* 1. HORIZONTAL CATEGORY BAR (PILLS) */}
      <div className="mb-5 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-primary" />
            Seleccionar Familia de Internos:
          </span>
          <Link
            to="/internals"
            search={{ tab: "towers" }}
            className="text-xs text-primary hover:underline flex items-center gap-1 font-medium transition-colors"
          >
            <Wrench className="w-3.5 h-3.5" />
            ¿Añadir o quitar piezas a las torres? Gestionar en Torres & Componentes →
          </Link>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none">
          {pricelistsData?.categories.map((c) => {
            const isSelected = activeCategory === c;
            const count = pricelistsData?.pricelists.filter((p) => p.category === c).length || 0;
            return (
              <button
                key={c}
                type="button"
                onClick={() => handleCategoryChange(c)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all flex items-center gap-2 border cursor-pointer ${
                  isSelected
                    ? "bg-primary text-primary-foreground border-primary shadow-xs font-semibold ring-2 ring-primary/20"
                    : "bg-card hover:bg-muted text-muted-foreground hover:text-foreground border-border"
                }`}
              >
                <span>{CATEGORY_NAMES_MAP[c] || c}</span>
                <Badge
                  variant={isSelected ? "secondary" : "outline"}
                  className={`text-[10px] px-1.5 py-0 h-4.5 ${
                    isSelected
                      ? "bg-white/20 text-white border-transparent"
                      : "text-muted-foreground"
                  }`}
                >
                  {count} {count === 1 ? "oferta" : "ofertas"}
                </Badge>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. EXECUTIVE SOURCING SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        {/* Card 1: Torres Nordex en Catálogo */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Building className="w-3.5 h-3.5 text-blue-500" />
              Torres en Catálogo
            </span>
            <Badge variant="secondary" className="text-[10px]">Nordex BOM</Badge>
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground mt-1">
            {filteredMatrixRows.length} Torres
          </div>
          <div className="text-[11px] text-muted-foreground">
            Modelos de aerogenerador configurados para {activeCategory}
          </div>
        </Card>

        {/* Card 2: Proveedores en Competición */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-500" />
              Proveedores Homologados
            </span>
            <Badge className="bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px]">
              {roundFilter}
            </Badge>
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground mt-1 truncate">
            {matrixData?.suppliers.length || 0} Proveedores
          </div>
          <div className="text-[11px] text-muted-foreground truncate" title={matrixData?.suppliers.map((s) => s.name).join(", ")}>
            {matrixData?.suppliers.map((s) => s.name).join(", ") || "Sin ofertas registradas"}
          </div>
        </Card>

        {/* Card 3: Mejor Oferta Landed Cost */}
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-emerald-500" />
              Mejor Oferta ({destRegion})
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40">
              Top Sourcing
            </Badge>
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground mt-1 truncate">
            {bestSupplierOverall?.name || "En evaluación"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {bestSupplierOverall && bestSupplierOverall.wins > 0
              ? `Líder en ${bestSupplierOverall.wins} de ${bestSupplierOverall.total} torres (Landed DAP ${destRegion})`
              : `Calculando costes de flete y aranceles hacia ${destRegion}`}
          </div>
        </Card>

        {/* Card 4: Parámetro Clave de Coste */}
        {activeCategory === "Cable Clamps" ? (
          <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between border-l-4 border-l-purple-500">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-purple-500" />
                Materia Prima: Poliamida PA6
              </span>
              <Badge variant="outline" className="text-[10px] text-purple-600 bg-purple-50 dark:bg-purple-950/40">
                ICIS Plásticos
              </Badge>
            </div>
            <div className="text-2xl font-bold tracking-tight text-foreground mt-1">
              2.85
              <span className="text-xs font-normal text-muted-foreground ml-1.5">€/kg</span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              Polímero ignífugo sin halógenos según norma IEC 61914
            </div>
          </Card>
        ) : activeCategory === "Tower Bolts" ? (
          <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between border-l-4 border-l-blue-500">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                Materia Prima: Acero 10.9
              </span>
              <Badge variant="outline" className="text-[10px] text-blue-600 bg-blue-50 dark:bg-blue-950/40">
                S&P Steel
              </Badge>
            </div>
            <div className="text-2xl font-bold tracking-tight text-foreground mt-1">
              920.00
              <span className="text-xs font-normal text-muted-foreground ml-1.5">€/t</span>
            </div>
            <div className="text-[11px] text-muted-foreground">
              Indexación a alambrón, aleaciones y recargos energéticos
            </div>
          </Card>
        ) : (
          <Card className="p-4 bg-card/60 backdrop-blur-sm border-border flex flex-col justify-between border-l-4 border-l-amber-500">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-amber-500" />
                Cobre LME Cash (Hedging)
              </span>
              <Badge variant="outline" className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/40">
                LME
              </Badge>
            </div>
            {isEditingCopper ? (
              <div className="flex items-center gap-2 mt-1">
                <Input
                  type="number"
                  step="0.01"
                  className="h-8 text-base font-bold"
                  value={copperRateInput}
                  onChange={(e) => setCopperRateInput(e.target.value)}
                  autoFocus
                />
                <Button size="sm" className="h-8 px-2.5" onClick={handleSaveCopper} disabled={updateCopperMutation.isPending}>
                  <Save className="w-3.5 h-3.5" />
                </Button>
                <Button size="sm" variant="ghost" className="h-8 px-2" onClick={() => setIsEditingCopper(false)}>
                  ✕
                </Button>
              </div>
            ) : (
              <div className="flex items-baseline justify-between mt-1">
                <div className="text-2xl font-bold tracking-tight text-foreground">
                  {currentCopper.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-xs font-normal text-muted-foreground ml-1.5">€/100kg</span>
                </div>
                <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground" onClick={() => setIsEditingCopper(true)}>
                  <Edit className="w-3 h-3 mr-1" /> Editar
                </Button>
              </div>
            )}
            <div className="text-[11px] text-muted-foreground">
              Recalcula el coste del metal de forma global en tiempo real
            </div>
          </Card>
        )}
      </div>

      {/* 3. MAIN TABS INTERFACE */}
      <Tabs defaultValue="matrix" className="w-full">
        <TabsList className="grid grid-cols-4 max-w-3xl mb-4 bg-muted/60">
          <TabsTrigger value="matrix" className="text-xs font-medium">
            <Layers className="w-3.5 h-3.5 mr-1.5" />
            Torres & Proveedores (Benchmark)
          </TabsTrigger>
          <TabsTrigger value="pvo_simulator" className="text-xs font-medium">
            <Calculator className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
            PVO & Demanda Master Schedule
          </TabsTrigger>
          <TabsTrigger value="pricelists" className="text-xs font-medium">
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
            Listas de Precios ({pricelistsData?.pricelists.length || 0})
          </TabsTrigger>
          <TabsTrigger value="catalog" className="text-xs font-medium">
            <Building className="w-3.5 h-3.5 mr-1.5" />
            Catálogo de Ingeniería ({towerBomData?.length || 0})
          </TabsTrigger>
        </TabsList>

        {/* ============================================================== */}
        {/* TAB 1: COMPARADOR MULTI-PROVEEDOR (MATRIX & LANDED BENCHMARK)  */}
        {/* ============================================================== */}
        <TabsContent value="matrix" className="space-y-4">
          {/* Controls & Filters Bar */}
          <Card className="p-4 bg-card/40 border-border">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                {/* Search */}
                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Buscar torre, SAP, NX Doc..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8 text-xs h-9"
                  />
                </div>

                {/* Destination Hub (Landed Cost Engine) */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5" /> Destino (Landed DAP):
                  </span>
                  <Select value={destRegion} onValueChange={(val) => setDestRegion(val)}>
                    <SelectTrigger className="w-44 text-xs h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DE">Alemania</SelectItem>
                      <SelectItem value="ES">España</SelectItem>
                      <SelectItem value="DK">Dinamarca</SelectItem>
                      <SelectItem value="PL">Polonia</SelectItem>
                      <SelectItem value="PT">Portugal</SelectItem>
                      <SelectItem value="FR">Francia</SelectItem>
                      <SelectItem value="SE">Suecia</SelectItem>
                      <SelectItem value="TR">Turquía</SelectItem>
                      <SelectItem value="CN">China</SelectItem>
                      <SelectItem value="US">Estados Unidos</SelectItem>
                      <SelectItem value="IN">India</SelectItem>
                      <SelectItem value="BR">Brasil</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Round Filter */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                    Ronda:
                  </span>
                  <Select value={roundFilter} onValueChange={(val) => setRoundFilter(val)}>
                    <SelectTrigger className="w-40 text-xs h-9">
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

                {/* Norm Filter */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Norma:</span>
                  <div className="flex border rounded-md overflow-hidden bg-background">
                    {["ALL", "IEC", "UL/CSA"].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNormFilter(n)}
                        className={`text-xs px-2.5 py-1 transition-colors ${
                          normFilter === n
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "text-muted-foreground hover:bg-muted"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                {/* View Mode Toggle */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Vista:</span>
                  <div className="flex border rounded-md overflow-hidden bg-background">
                    <button
                      type="button"
                      onClick={() => setViewMode("tower")}
                      className={`text-xs px-2.5 py-1 flex items-center gap-1 transition-colors cursor-pointer ${
                        viewMode === "tower"
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:bg-muted"
                      }`}
                      title="Agrupar por modelo de torre calculando el precio total del kit de componentes"
                    >
                      <Building className="w-3 h-3" /> Modelo de Torre (Kit)
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("component")}
                      className={`text-xs px-2.5 py-1 flex items-center gap-1 transition-colors cursor-pointer ${
                        viewMode === "component"
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:bg-muted"
                      }`}
                      title="Mostrar líneas individuales de cada componente"
                    >
                      <Layers className="w-3 h-3" /> Componentes
                    </button>
                  </div>
                </div>

                {viewMode === "tower" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleToggleExpandAll}
                    className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1"
                  >
                    {expandedRows.size >= filteredMatrixRows.length && filteredMatrixRows.length > 0 ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" /> Colapsar Todo
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" /> Expandir Todo
                      </>
                    )}
                  </Button>
                )}
              </div>

              {/* Status summary */}
              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <span>
                  Mostrando <strong>{filteredMatrixRows.length}</strong> {viewMode === "tower" ? "modelos de torre" : "líneas de componente"}
                </span>
                <Badge variant="outline" className="text-[11px] text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30">
                  <CheckCircle2 className="w-3 h-3 mr-1" /> Mejor precio resaltado en verde
                </Badge>
              </div>
            </div>
          </Card>

          {/* Large Side-by-Side Matrix Table */}
          <Card className="overflow-hidden border-border">
            <div className="overflow-x-auto max-h-[620px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                  <tr>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[200px]">
                      {viewMode === "tower" ? "Torre / Modelo (BOM)" : "Torre / Modelo"}
                    </th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[200px]">
                      {viewMode === "tower" ? "Kit / Configuración" : "Componente / SAP"}
                    </th>
                    {viewMode === "tower" ? (
                      <th className="p-3 font-semibold text-muted-foreground text-center w-28">
                        Piezas Kit
                      </th>
                    ) : activeCategory === "Tower Bolts" ? (
                      <>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-28">Brida</th>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY</th>
                      </>
                    ) : activeCategory === "Cable Clamps" ? (
                      <>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-28">Material</th>
                        <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY / Torre</th>
                      </>
                    ) : (
                      <th className="p-3 font-semibold text-muted-foreground text-center w-24">Cobre (kg)</th>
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
                          {viewMode === "tower" ? "Total Kit Landed DAP" : "Precio Landed DAP"}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredMatrixRows.map((row, rIdx) => {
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
                                        ? "Ocultar BOM"
                                        : `Ver BOM (${row.subItems?.length || 0} modelos · ${row.totalQuantity || row.quantity || 1} uds)`}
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
                                {row.totalQuantity || row.quantity || 1} uds / kit
                              </Badge>
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                {row.itemCount ? `${row.itemCount} tipos distintos` : "Kit único"}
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
                                {row.quantity || 1} uds
                              </td>
                            </>
                          ) : activeCategory === "Cable Clamps" ? (
                            <>
                              <td className="p-3 text-center">
                                <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded text-[11px] font-medium">
                                  Poliamida PA6
                                </span>
                              </td>
                              <td className="p-3 text-center font-mono font-bold text-primary">
                                {row.quantity || 1} uds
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
                                      {quote.landedDap.toLocaleString("es-ES", { minimumFractionDigits: 2 })} €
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
                                          DAP Oficial
                                        </Badge>
                                      )}
                                    </div>

                                    {viewMode === "tower" && row.totalQuantity && row.totalQuantity > 1 && (
                                      <div className="text-[10px] text-muted-foreground font-mono">
                                        Media: {(quote.landedDap / row.totalQuantity).toFixed(2)} €/ud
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
                                          {quote.deltaYoYPercent < 0 ? " 📉" : " 📈"}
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
                                    Desglose BOM de Componentes — {row.towerModel} ({row.subItems?.length || 0} referencias):
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">
                                    Total piezas en kit: <strong className="text-foreground font-mono">{row.totalQuantity || row.quantity} uds</strong>
                                  </span>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left text-xs border-collapse">
                                    <thead>
                                      <tr className="border-b text-[10px] text-muted-foreground uppercase bg-muted/40">
                                        <th className="p-2 font-semibold">Componente / Modelo</th>
                                        <th className="p-2 font-semibold">SAP / NX-Doc</th>
                                        <th className="p-2 font-semibold text-center">Cantidad / Torre</th>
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
                                            {sub.quantity} uds
                                          </td>
                                          {matrixData?.suppliers.map((sup) => {
                                            const sq = sub.quotes[sup.name];
                                            return (
                                              <td key={sup.name} className="p-2 text-center border-l font-mono">
                                                {sq ? (
                                                  <div>
                                                    <span className="font-semibold text-foreground">
                                                      {sq.lineTotal.toLocaleString("es-ES", { minimumFractionDigits: 2 })} €
                                                    </span>
                                                    <span className="text-[10px] text-muted-foreground block">
                                                      ({sq.unitPrice.toFixed(2)} €/ud)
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
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 2: PVO & DEMANDA REAL MASTER SCHEDULE                       */}
        {/* ============================================================== */}
        <TabsContent value="pvo_simulator" className="space-y-6">
          {/* Header Card with Real Demand from Master Schedule */}
          <Card className="p-6 border-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-emerald-600" />
                  Purchasing Volume Obligation (PVO) — Demanda Master Schedule 2027
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Calculado en tiempo real cruzando los proyectos reales de entrega de aerogeneradores con los precios Landed DAP por región.
                </p>
              </div>
              <Badge className="bg-emerald-600 text-white font-mono text-xs px-3 py-1 self-start sm:self-auto">
                {pvoData?.totalWtg.toLocaleString("es-ES")} Aerogeneradores Planificados
              </Badge>
            </div>

            {/* Regional Demand & 100% PVO Table */}
            <div className="overflow-x-auto border rounded-lg mb-6">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/70 border-b">
                  <tr>
                    <th className="p-3 font-semibold">Región / Hub de Entrega</th>
                    <th className="p-3 font-semibold text-center w-28">Demanda (WTG)</th>
                    {pvoData?.suppliers.map((sup) => (
                      <th key={sup} className="p-3 font-semibold text-right">
                        100% PVO {sup}
                      </th>
                    ))}
                    <th className="p-3 font-semibold text-center w-36">Mejor Oferta Regional</th>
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
                        {r.wtgCount} torres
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
                  Reparto de Cuota de Mercado (Dual Sourcing)
                </div>

                {/* Lynxeo Slider */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-semibold flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
                      Lynxeo (Polonia / UE)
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
                    Proveedor primario europeo · Menor flete y 0% arancel en UE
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
                    Proveedor asiático · Menor coste de fabricación (Hollow)
                  </div>
                </div>
              </div>

              {/* Real-time KPI Card */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="p-4 bg-card border-border">
                  <div className="text-xs text-muted-foreground">Volumen Total Proyectado</div>
                  <div className="text-2xl font-bold text-foreground mt-1">
                    {((pvoData?.totalProjectedCost || 0) / 1_000_000).toFixed(2)} M€
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1">Demanda contratada 2027</div>
                </Card>

                <Card className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/30">
                  <div className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Ahorro Neto Estimado (YoY)</div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                    {((pvoData?.netSavings || 0) / 1_000).toFixed(0)} k€
                  </div>
                  <div className="text-[11px] text-emerald-600/80 font-medium mt-1">
                    {pvoData?.netSavingsPercent.toFixed(1)}% vs. Contrato 2026
                  </div>
                </Card>

                {pvoData?.spendPerSupplier.map((s) => (
                  <Card key={s.supplierName} className="p-4 bg-card border-border">
                    <div className="text-xs text-muted-foreground">Gasto Asignado {s.supplierName}</div>
                    <div className="text-lg font-bold text-foreground mt-1">
                      {(s.spendAmount / 1_000_000).toFixed(2)} M€
                    </div>
                    <div className="text-[11px] text-muted-foreground">Cuota: {s.sow}%</div>
                  </Card>
                ))}
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 3: PRICELISTS MANAGER & EXCEL IMPORT                       */}
        {/* ============================================================== */}
        <TabsContent value="pricelists" className="space-y-4">
          {/* Header Action Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-card/60 backdrop-blur-sm border rounded-lg">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                Listas de Precios de {activeCategory}
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {categorySuppliers.length} proveedor(es) homologado(s) en la base de datos para esta categoría.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="text-xs gap-1.5"
                onClick={() => {
                  if (pricelistsData?.pricelists && pricelistsData.pricelists.length > 0) {
                    setImportTargetPricelistId(pricelistsData.pricelists[0].id);
                  }
                  setIsImportModalOpen(true);
                }}
              >
                <Upload className="w-3.5 h-3.5 text-primary" />
                Cargar Oferta Excel
              </Button>

              <Button
                size="sm"
                className="text-xs gap-1.5 bg-primary text-primary-foreground font-medium shadow-xs"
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
                Nueva Lista de Precios
              </Button>
            </div>
          </div>

          {/* Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {pricelistsData?.pricelists
              .filter((pl) => pl.category === activeCategory)
              .map((pl) => (
                <Card key={pl.id} className="p-5 border-border flex flex-col justify-between hover:shadow-md transition-shadow">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div>
                        <h3 className="font-bold text-base text-foreground flex items-center gap-1.5">
                          {pl.supplierName}
                          <span className="text-xs font-normal text-muted-foreground">({pl.supplierCountry})</span>
                        </h3>
                        <div className="text-xs text-muted-foreground mt-0.5">{pl.round} · Campaña {pl.year}</div>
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
                      {pl.notes || "Lista de precios oficial cargada desde Excel del comprador."}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-border flex items-center justify-between">
                    <div className="text-xs">
                      <span className="font-bold text-foreground">{pl.itemCount}</span>{" "}
                      <span className="text-muted-foreground">torres cotizadas</span>
                    </div>
                    <Button
                      variant="default"
                      size="sm"
                      className="text-xs"
                      onClick={() => setSelectedPricelistId(pl.id)}
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      Ver / Editar Líneas
                    </Button>
                  </div>
                </Card>
              ))}
          </div>

          {/* Modal: Bulk Import Excel */}
          <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
            <DialogContent className="sm:max-w-[780px] max-h-[88vh] flex flex-col">
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-primary" />
                  Cargar Oferta de Proveedor desde Excel (.xlsx)
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Importa listas de precios en formato tabular estándar (Cables/Tornillería) o formato matriz multi-columna (Abrazaderas).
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
                  <Upload className="w-3.5 h-3.5" /> Subir Archivo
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
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Formatos Admitidos & Plantillas de Ejemplo
                </button>
              </div>

              {importModalTab === "upload" ? (
                <div className="space-y-4 py-2 flex-1 overflow-y-auto">
                  {/* Target Pricelist Select */}
                  <div className="grid gap-1.5">
                    <Label className="text-xs font-semibold">Lista de Precios Destino</Label>
                    <Select value={importTargetPricelistId} onValueChange={setImportTargetPricelistId}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Selecciona la lista destino..." />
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
                      {importFileName ? importFileName : "Haz clic para seleccionar o arrastra el archivo Excel"}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Detecta automáticamente el formato (Tabular o Matriz de Abrazaderas)
                    </p>
                  </div>

                  {/* Format Detected Indicator */}
                  {importDetectedFormat && (
                    <div className="p-3 rounded-lg border bg-muted/40 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <span className="font-semibold text-foreground">Formato detectado: </span>
                          <span className="text-primary font-medium">{importDetectedFormat}</span>
                        </div>
                      </div>
                      <Badge variant="secondary" className="font-mono text-[11px] font-semibold">
                        {importPreviewItems.length} líneas
                      </Badge>
                    </div>
                  )}

                  {/* Preview Table */}
                  {importPreviewItems.length > 0 && (
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold">
                          Previsualización de Líneas ({importPreviewItems.length} detectadas)
                        </span>
                        <Badge className="bg-emerald-600 text-white text-[10px]">Listo para Importar</Badge>
                      </div>
                      <div className="max-h-48 overflow-y-auto border rounded-md">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-muted sticky top-0 border-b">
                            <tr>
                              <th className="p-2">Torre</th>
                              <th className="p-2">Componente</th>
                              <th className="p-2">SAP</th>
                              <th className="p-2 text-center">Cant.</th>
                              <th className="p-2 text-right">Precio Ofertado</th>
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
                          <span className="font-bold text-sm text-foreground">Caso 1: Formato Tabular Estándar</span>
                          <Badge variant="outline" className="text-[10px]">Cables · Tornillería · Equipos</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Estructura tradicional por columnas donde cada fila representa una línea de producto o kit asignado a una torre.
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={handleDownloadTabularTemplate} className="gap-1.5 text-xs shrink-0 cursor-pointer">
                        <Download className="w-3.5 h-3.5 text-primary" /> Descargar Plantilla (.xlsx)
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
                            <th className="p-2 text-right">Precio Ofertado *</th>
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
                      <span className="font-semibold text-foreground">ℹ️ Región y Landed Cost:</span> Las regiones de suministro no se eligen en este Excel; se configuran en el ERP al registrar al proveedor. El motor del ERP calcula automáticamente el coste de entrega a los destinos autorizados.
                    </div>
                  </Card>

                  {/* Case 2: Multi-Column Matrix Format */}
                  <Card className="p-4 border-border space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-foreground">Caso 2: Formato Matriz Multi-Columna</span>
                          <Badge variant="outline" className="text-[10px]">Abrazaderas (Clamps) · Hardware Kits</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Estructura horizontal (estilo ID-Technik). Los precios unitarios (€/ud) y códigos SAP se sitúan en las cabeceras por columna, y en las filas se detallan las cantidades por modelo de torre.
                        </p>
                      </div>
                      <Button size="sm" variant="default" onClick={handleDownloadMatrixTemplate} className="gap-1.5 text-xs shrink-0 cursor-pointer">
                        <Download className="w-3.5 h-3.5" /> Descargar Plantilla (.xlsx)
                      </Button>
                    </div>

                    <div className="overflow-x-auto border rounded-md">
                      <table className="w-full text-[11px] text-left">
                        <tbody className="divide-y divide-border font-mono">
                          <tr className="bg-muted/50 font-semibold text-muted-foreground">
                            <td className="p-1.5 border-r">Fila 2: Precios Unitarios</td>
                            <td className="p-1.5">Unit Price:</td>
                            <td className="p-1.5 font-bold text-emerald-600">4.85 €</td>
                            <td className="p-1.5 font-bold text-emerald-600">7.20 €</td>
                            <td className="p-1.5 font-bold text-emerald-600">1.45 €</td>
                          </tr>
                          <tr className="bg-muted font-bold text-foreground">
                            <td className="p-1.5 border-r">Fila 3: Componente</td>
                            <td className="p-1.5">Tower Model</td>
                            <td className="p-1.5">Clamp K 26/38</td>
                            <td className="p-1.5">Clamp K 50/75</td>
                            <td className="p-1.5">Rubber-inlay</td>
                          </tr>
                          <tr className="bg-muted/30 text-muted-foreground">
                            <td className="p-1.5 border-r">Fila 4: SAP</td>
                            <td className="p-1.5">SAP Number</td>
                            <td className="p-1.5">8012615</td>
                            <td className="p-1.5">8021810</td>
                            <td className="p-1.5">8034501</td>
                          </tr>
                          <tr className="hover:bg-muted/20">
                            <td className="p-1.5 border-r text-muted-foreground">Filas 5+: Cantidades</td>
                            <td className="p-1.5 font-semibold text-foreground">TS105</td>
                            <td className="p-1.5 font-bold text-primary">48 uds</td>
                            <td className="p-1.5 font-bold text-primary">24 uds</td>
                            <td className="p-1.5 font-bold text-primary">24 uds</td>
                          </tr>
                          <tr className="hover:bg-muted/20">
                            <td className="p-1.5 border-r text-muted-foreground">Filas 5+: Cantidades</td>
                            <td className="p-1.5 font-semibold text-foreground">TS125-01</td>
                            <td className="p-1.5 font-bold text-primary">60 uds</td>
                            <td className="p-1.5 font-bold text-primary">30 uds</td>
                            <td className="p-1.5 font-bold text-primary">30 uds</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <span className="font-semibold text-foreground">ℹ️ Cómo lo calcula el ERP:</span> El sistema multiplica cada cantidad por su precio unitario de cabecera y suma todas las abrazaderas para obtener el precio total del kit por torre.
                    </div>
                  </Card>
                </div>
              )}

              <DialogFooter className="border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setIsImportModalOpen(false)}>
                  Cerrar
                </Button>
                {importModalTab === "upload" && (
                  <Button
                    size="sm"
                    onClick={handleConfirmImport}
                    disabled={!importTargetPricelistId || importPreviewItems.length === 0 || importItemsMutation.isPending}
                  >
                    {importItemsMutation.isPending ? "Guardando..." : "Confirmar e Importar"}
                  </Button>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Modal: Create New Pricelist */}
          <Dialog open={isNewPricelistOpen} onOpenChange={setIsNewPricelistOpen}>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-primary" />
                  Nueva Lista de Precios — {activeCategory}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Crea una nueva ronda u oferta para un proveedor registrado en la categoría.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">Proveedor Homologado *</Label>
                  {categorySuppliers.length > 0 ? (
                    <Select
                      value={newPlSupplierId}
                      onValueChange={(val) => {
                        setNewPlSupplierId(val);
                        const sup = categorySuppliers.find((s) => s.id === val);
                        if (sup?.incoterm) {
                          setNewPlIncoterm(sup.incoterm);
                        }
                      }}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Selecciona un proveedor..." />
                      </SelectTrigger>
                      <SelectContent>
                        {categorySuppliers.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="text-xs">
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-md text-xs text-amber-800 dark:text-amber-300">
                      No hay proveedores registrados para {activeCategory}.
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label className="text-xs font-semibold">Incoterm</Label>
                    <Select value={newPlIncoterm} onValueChange={setNewPlIncoterm}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EXW" className="text-xs">EXW — En Fábrica</SelectItem>
                        <SelectItem value="FCA" className="text-xs">FCA — Franco Transportista</SelectItem>
                        <SelectItem value="DAP" className="text-xs">DAP — Entregado en Destino</SelectItem>
                        <SelectItem value="DDP" className="text-xs">DDP — Entregado con Aranceles</SelectItem>
                        <SelectItem value="CIF" className="text-xs">CIF — Cost, Insurance & Freight</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid gap-1.5">
                    <Label className="text-xs font-semibold">Moneda de Cotización</Label>
                    <Select value={newPlCurrency} onValueChange={setNewPlCurrency}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EUR" className="text-xs">EUR (€) — Euro</SelectItem>
                        <SelectItem value="USD" className="text-xs">USD ($) — Dólar Americano</SelectItem>
                        <SelectItem value="RMB" className="text-xs">RMB (¥) — Yuan Chino</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label className="text-xs font-semibold">Año / Campaña</Label>
                    <Input
                      type="number"
                      value={newPlYear}
                      onChange={(e) => setNewPlYear(parseInt(e.target.value) || 2027)}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label className="text-xs font-semibold">Ronda de Negociación</Label>
                    <Select value={newPlRound} onValueChange={setNewPlRound}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Round 1" className="text-xs">Ronda 1 (RFQ Inicial)</SelectItem>
                        <SelectItem value="Round 2" className="text-xs">Ronda 2 (Negociación)</SelectItem>
                        <SelectItem value="Round 3" className="text-xs">Ronda 3 (Ajuste Final)</SelectItem>
                        <SelectItem value="Final / Awarded" className="text-xs">Final / Adjudicado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">Observaciones / Alcance</Label>
                  <Input
                    placeholder="Ej. Oferta con precio DAP entregado en destino..."
                    value={newPlNotes}
                    onChange={(e) => setNewPlNotes(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <DialogFooter className="border-t pt-3">
                <Button variant="outline" size="sm" onClick={() => setIsNewPricelistOpen(false)}>
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  onClick={handleCreatePricelist}
                  disabled={!newPlSupplierId || createPricelistMutation.isPending}
                >
                  {createPricelistMutation.isPending ? "Creando..." : "Crear Lista de Precios"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TabsContent>

        {/* ============================================================== */}
        {/* TAB 4: MASTER TOWER BOM (663 COMPONENTS FROM EXCEL)            */}
        {/* ============================================================== */}
        <TabsContent value="catalog" className="space-y-4">
          <Card className="p-4 bg-card/40 border-border">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-muted-foreground" />
                  <Input
                    placeholder="Buscar componente, SAP, NX Doc..."
                    value={bomSearchTerm}
                    onChange={(e) => setBomSearchTerm(e.target.value)}
                    className="pl-8 h-9 text-xs"
                  />
                </div>

                <Select value={bomCategoryFilter} onValueChange={setBomCategoryFilter}>
                  <SelectTrigger className="w-44 h-9 text-xs">
                    <SelectValue placeholder="Categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Todas las Categorías</SelectItem>
                    <SelectItem value="LV-Cables">LV-Cables</SelectItem>
                    <SelectItem value="MV-Cables">MV-Cables</SelectItem>
                    <SelectItem value="Tower Bolts">Tower Bolts</SelectItem>
                    <SelectItem value="Cable Clamps">Cable Clamps</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={bomTowerFilter} onValueChange={setBomTowerFilter}>
                  <SelectTrigger className="w-80 h-9 text-xs">
                    <SelectValue placeholder="Modelo Canónico de Torre" />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    <SelectItem value="ALL">Todas las Torres ({uniqueBomTowers.length})</SelectItem>
                    {uniqueBomTowers.map((tm) => (
                      <SelectItem key={tm.model} value={tm.model} className="text-xs">
                        <span className="font-medium">{tm.fullName}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="text-xs text-muted-foreground flex items-center gap-2">
                <span>Total: <strong>{filteredBomItems.length}</strong> componentes en BOM</span>
                <Badge variant="outline" className="text-[11px] text-blue-600 bg-blue-50 dark:bg-blue-950/30">
                  <Layers className="w-3 h-3 mr-1" /> Vinculado a Master Schedule
                </Badge>
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden border-border">
            <div className="overflow-x-auto max-h-[620px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-muted/80 backdrop-blur-sm sticky top-0 z-10 border-b border-border shadow-xs">
                  <tr>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[160px]">Modelo de Torre</th>
                    <th className="p-3 font-semibold text-muted-foreground w-28">Categoría</th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[220px]">Componente & Ensamblaje</th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[170px]">Códigos Oficiales</th>
                    <th className="p-3 font-semibold text-muted-foreground text-center w-28">Brida / Ubic.</th>
                    <th className="p-3 font-semibold text-muted-foreground text-center w-24">QTY / Longitud</th>
                    <th className="p-3 font-semibold text-muted-foreground text-center w-28">Materia Prima</th>
                    <th className="p-3 font-semibold text-muted-foreground min-w-[180px]">Tapa / Protección</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredBomItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30 transition-colors">
                      <td className="p-3 text-foreground min-w-[260px]">
                        <div className="font-semibold text-xs text-foreground leading-snug">
                          {item.fullTowerName || item.towerModel}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Badge variant="secondary" className="font-mono text-[10px] py-0 px-1.5 font-medium">
                            {item.towerModel}
                          </Badge>
                          {item.norm && item.norm !== "Universal" && (
                            <Badge variant="outline" className="text-[9px] py-0 px-1 font-normal">
                              {item.norm}
                            </Badge>
                          )}
                          <span className="text-[10px] text-muted-foreground font-sans">
                            {item.platform || "Delta 4000"}
                          </span>
                        </div>
                      </td>

                      <td className="p-3">
                        <Badge
                          variant="secondary"
                          className={`text-[10px] ${
                            item.category === "LV-Cables"
                              ? "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                              : item.category === "MV-Cables"
                              ? "bg-purple-100 dark:bg-purple-950/50 text-purple-800 dark:text-purple-300"
                              : item.category === "Cable Clamps"
                              ? "bg-teal-100 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300"
                              : "bg-blue-100 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300"
                          }`}
                        >
                          {item.category}
                        </Badge>
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          {item.subCategory || "-"}
                        </div>
                      </td>

                      <td className="p-3 font-medium text-foreground">
                        <div className="truncate max-w-[240px]" title={item.componentName}>
                          {item.componentName}
                        </div>
                        {item.voltageClassKv && (
                          <div className="text-[10px] text-muted-foreground">
                            {item.voltageClassKv} kV · {item.crossSectionMm2}
                          </div>
                        )}
                      </td>

                      <td className="p-3 font-mono text-[11px]">
                        <div>SAP: <strong className="text-foreground">{item.sapCode || "-"}</strong></div>
                        <div className="text-muted-foreground">NX: {item.nxDoc || "-"}</div>
                      </td>

                      <td className="p-3 text-center">
                        {item.flangeLocation ? (
                          <span className="inline-block px-2 py-0.5 rounded bg-muted font-medium text-[11px]">
                            {item.flangeLocation}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>

                      <td className="p-3 text-center font-mono font-medium">
                        {item.category === "Tower Bolts" ? (
                          <span className="font-bold text-primary">{item.quantity} sets</span>
                        ) : (
                          <span>{item.lengthM} m</span>
                        )}
                      </td>

                      <td className="p-3 text-center font-mono">
                        {item.cuContentKg && item.cuContentKg > 0 ? (
                          <span className="text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded font-medium text-[11px]">
                            {item.cuContentKg} kg Cu
                          </span>
                        ) : item.totalWeightKg && item.totalWeightKg > 0 ? (
                          <span className="text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[11px]">
                            {item.totalWeightKg} kg
                          </span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>

                      <td className="p-3 text-[11px]">
                        {item.capMaterialName ? (
                          <div>
                            <div className="truncate max-w-[170px] text-foreground font-medium" title={item.capMaterialName}>
                              {item.capMaterialName}
                            </div>
                            <div className="text-muted-foreground font-mono text-[10px]">
                              SAP: {item.capSapCode || "-"}
                            </div>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* 3. DETAIL / EDIT ITEMS MODAL */}
      <Dialog open={!!selectedPricelistId} onOpenChange={(open) => !open && setSelectedPricelistId(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center justify-between">
              <span>Líneas de Precio: {detailsData?.header?.supplierName} ({detailsData?.header?.round})</span>
              <Badge variant="outline" className="font-mono text-xs">{detailsData?.items.length || 0} referencias</Badge>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Edita el coste de fabricación base (Hollow Price) para cada modelo de torre. El precio EXW final se recalcula automáticamente con el cobre LME.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto py-2">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted sticky top-0 border-b">
                <tr>
                  <th className="p-2 font-semibold">Torre</th>
                  <th className="p-2 font-semibold">Componente / SAP</th>
                  <th className="p-2 font-semibold text-center">Cobre (kg)</th>
                  <th className="p-2 font-semibold text-right">Precio Hollow</th>
                  <th className="p-2 font-semibold text-right">Precio EXW Calc.</th>
                  <th className="p-2 font-semibold text-center">Acción</th>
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
                        <span className="font-bold">{it.hollowPrice.toLocaleString("es-ES", { minimumFractionDigits: 2 })} €</span>
                      )}
                    </td>
                    <td className="p-2 text-right font-mono font-medium text-emerald-600">
                      {(it.hollowPrice + (it.cuContentKg * currentCopper) / 100).toLocaleString("es-ES", { minimumFractionDigits: 2 })} €
                    </td>
                    <td className="p-2 text-center">
                      {editingItemId === it.id ? (
                        <div className="flex items-center justify-center gap-1">
                          <Button size="sm" className="h-6 px-2 text-[10px]" onClick={() => updateItemMutation.mutate({ id: it.id, hollowPrice: parseFloat(editingHollowPrice) || 0 })} disabled={updateItemMutation.isPending}>
                            Guardar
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
                          <Edit className="w-3 h-3 mr-1" /> Editar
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
              Cobre de referencia aplicado: <strong>{currentCopper} €/100kg</strong>
            </span>
            <Button variant="outline" size="sm" onClick={() => setSelectedPricelistId(null)}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
